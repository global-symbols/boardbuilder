import {Injectable} from '@angular/core';
import {Router} from '@angular/router';
import {OAuthErrorEvent, OAuthService} from 'angular-oauth2-oidc';
import {BehaviorSubject, combineLatest, Observable, ReplaySubject} from 'rxjs';
import {filter, map} from 'rxjs/operators';

// localStorage key written on logout so other tabs log out too. It holds a
// timestamp only, never a token.
export const LOGOUT_SIGNAL_KEY = 'bb_logout';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private isAuthenticatedSubject$ = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject$.asObservable();

  private isDoneLoadingSubject$ = new ReplaySubject<boolean>();
  public isDoneLoading$ = this.isDoneLoadingSubject$.asObservable();

  /**
   * Publishes `true` if and only if (a) all the asynchronous initial
   * login calls have completed or errorred, and (b) the user ended up
   * being authenticated.
   *
   * In essence, it combines:
   *
   * - the latest known state of whether the user is authorized
   * - whether the ajax calls for initial log in have all been done
   */
  public canActivateProtectedRoutes$: Observable<boolean> = combineLatest([
    this.isAuthenticated$,
    this.isDoneLoading$
  ]).pipe(map(values => values.every(b => b)));

  private navigateToLoginPage() {
    // console.warn('navigateToLoginPage was called');
    // TODO: Remember current URL
    this.router.navigateByUrl('/');
  }

  constructor(
    private oauthService: OAuthService,
    private router: Router,
  ) {
    // Useful for debugging:
    this.oauthService.events.subscribe(event => {
      if (event instanceof OAuthErrorEvent) {
        // console.error(event);
      } else {
        // console.warn(event);
      }
      // this.dumpState();
    });

    // This is tricky, as it might cause race conditions (where access_token is set in another
    // tab before everything is said and done there.
    // TODO: Improve this setup.

    // Subscribe to changes in localStorage, and filter by access_token
    window.addEventListener('storage', (event) => {
      // Another tab logged out. Tokens are per-tab (sessionStorage), so clear ours
      // too. That tab already ended the Global Symbols session, so don't redirect.
      if (event.key === LOGOUT_SIGNAL_KEY) {
        this.oauthService.logOut(true);
        return;
      }

      // The `key` is `null` if the event was caused by `.clear()`
      if (event.key !== 'access_token' && event.key !== null) {
        return;
      }

      // console.warn('Noticed changes to access_token (most likely from another tab), updating isAuthenticated', event);
      this.isAuthenticatedSubject$.next(this.oauthService.hasValidAccessToken());

      if (!this.oauthService.hasValidAccessToken()) {
        // console.warn('NO VALID ACCESS TOKEN, NAVIGATING TO LOGIN PAGE!');
        this.navigateToLoginPage();
      }
    });

    // Keep isAuthenticatedSubject$ up to date on all oauth events
    this.oauthService.events
      .subscribe(_ => {
        this.isAuthenticatedSubject$.next(this.oauthService.hasValidAccessToken());
      });

    // TURN THIS ON TO LOG ALL OAUTH EVENTS
    // this.oauthService.events.subscribe(_ => console.log('oauth event ', _));

    // When a token is received, loadUserProfile().
    this.oauthService.events
      .pipe(filter(e => ['token_received'].includes(e.type)))
      .subscribe(e => {
        // console.log('token_received, loading user profile', e);
        this.oauthService.loadUserProfile();
      });

    // When the user logs out or there is a problem with the oauth session, redirect to the login page
    this.oauthService.events
      .pipe(filter(e => ['session_terminated', 'session_error', 'logout'].includes(e.type)))
      .subscribe(e => {
        // console.warn('PROBLEM DETECTED WITH SESSION. GOING TO LOGIN PAGE.', e);
        this.navigateToLoginPage();
      });

    // TEMPORARY [bb-auth] logging: shows when a login answer arrives and what the
    // tab has stored at that moment (key names only). Remove once new-tab login is sorted.
    window.addEventListener('message', (event) => {
      if (event.origin === location.origin && typeof event.data === 'string' && event.data.startsWith('#')) {
        this.authLog('login answer arrived', {
          hasCode: /[?&#]code=/.test(event.data),
          error: (event.data.match(/[?&#]error=([^&]+)/) || [])[1] || null,
        });
      }
    });
    document.addEventListener('prerenderingchange', () => this.authLog('page shown after prerender'));

    this.oauthService.setupAutomaticSilentRefresh();
  }

  // TEMPORARY: log a step of the start-up login with the names (never the values)
  // of what this tab has stored.
  private authLog(step: string, extra: object = {}) {
    try {
      let keys: string[] = [];
      try { keys = Object.keys(sessionStorage); } catch (e) { /* storage unavailable */ }
      console.info('[bb-auth]', step, JSON.stringify({
        ms: Math.round(performance.now()),
        prerendering: !!(document as any).prerendering,
        stored: keys,
        ...extra,
      }));
    } catch (e) { /* logging must never break login */ }
  }

  // Resolves once the page is really shown. Chrome can prerender a page (e.g.
  // while an address is pasted) and swaps in the tab's own storage when it is
  // shown, which would lose what the login stored during the prerender.
  private whenShown(): Promise<void> {
    if (!(document as any).prerendering) {
      return Promise.resolve();
    }
    this.authLog('waiting: page is being prerendered');
    return new Promise(resolve =>
      document.addEventListener('prerenderingchange', () => resolve(), {once: true}));
  }

  // Silent login, retried once if the answer fails the nonce check because what
  // this tab stored before asking has gone.
  private silentLogin(retry = true): Promise<void> {
    this.authLog(retry ? 'silent login: start' : 'silent login: retry');
    return this.oauthService.silentRefresh()
      .then(() => this.authLog('silent login: ok'))
      .catch(result => {
        const reason = result && result.reason;
        this.authLog('silent login: failed', {
          type: result && result.type,
          reason: (reason && (reason.type || reason.error)) || null,
          error: (reason && reason.params && reason.params.error) || null,
        });
        if (retry && reason && reason.type === 'invalid_nonce_in_state') {
          return this.silentLogin(false);
        }
        return Promise.reject(result);
      });
  }

  public runInitialLoginSequence(): Promise<void> {
    if (location.hash) {
      // console.log('Encountered hash fragment, plotting as table...');
      // console.table(location.hash.substr(1).split('&').map(kvp => kvp.split('=')));
    }

    // 0. LOAD CONFIG:
    // First we have to check to see how the IdServer is
    // currently configured:
    this.authLog('start', {activationStart: Math.round((performance.getEntriesByType('navigation')[0] as any)?.activationStart || 0)});

    return this.whenShown()
      .then(() => this.oauthService.loadDiscoveryDocument())

      // For demo purposes, we pretend the previous call was very slow
      // .then(() => new Promise(resolve => setTimeout(() => resolve(), 2000)))

      // 1. HASH LOGIN:
      // Try to log in via hash fragment after redirect back
      // from IdServer from initImplicitFlow:
      // A failure here is ignored so the silent login below still runs: the
      // address can hold an old ?code=&state= (e.g. autocompleted from browser
      // history) that belongs to another tab's login and can never validate.
      .then(() => this.oauthService.tryLogin().catch(e => {
        this.authLog('address login failed, ignoring', {type: e && e.type});
        return false;
      }))

      .then(() => {
        if (this.oauthService.hasValidAccessToken()) {
          return Promise.resolve();
        }

        // 2. SILENT LOGIN:
        // Try to log in via a refresh because then we can prevent
        // needing to redirect the user:
        // console.log('running silent refresh');
        return this.silentLogin()
          .catch(result => {
            // console.log('caught silent refresh error:', result);
            // Subset of situations from https://openid.net/specs/openid-connect-core-1_0.html#AuthError
            // Only the ones where it's reasonably sure that sending the
            // user to the IdServer will help.
            const errorResponsesRequiringUserInteraction = [
              'interaction_required',
              'login_required',
              'account_selection_required',
              'consent_required',
            ];

            if (result
              && result.reason
              && errorResponsesRequiringUserInteraction.indexOf(result.reason.error) >= 0) {

              // 3. ASK FOR LOGIN:
              // At this point we know for sure that we have to ask the
              // user to log in, so we redirect them to the IdServer to
              // enter credentials.
              //
              // Enable this to ALWAYS force a user to login.
              // this.oauthService.initImplicitFlow();
              //
              // Instead, we'll now do this:
              // console.warn('User interaction is needed to log in, we will wait for the user to manually log in.');
              return Promise.resolve();
            }

            // We can't handle the truth, just pass on the problem to the next handler.
            return Promise.reject(result);
          });
      })

      .then(() => {
        this.authLog('done', {loggedIn: this.oauthService.hasValidAccessToken()});
        this.isDoneLoadingSubject$.next(true);

        // console.log('finished isDoneLoadingSubject:');

        // Check for the strings 'undefined' and 'null' just to be sure. Our current
        // login(...) should never have this, but in case someone ever calls
        // initImplicitFlow(undefined | null) this could happen.
        if (this.oauthService.state && this.oauthService.state !== 'undefined' && this.oauthService.state !== 'null') {
          let stateUrl = this.oauthService.state;
          if (stateUrl.startsWith('/') === false) {
            stateUrl = decodeURIComponent(stateUrl);
          }
          // console.log(`There was state of ${this.oauthService.state}, so we are sending you to: ${stateUrl}`);
          this.router.navigateByUrl(stateUrl);
        }
      })
      .catch(() => {
        this.authLog('done after an error', {loggedIn: this.oauthService.hasValidAccessToken()});
        this.isDoneLoadingSubject$.next(true);
      });
  }

  public login(targetUrl?: string) {
    // console.log('login was called', targetUrl);
    // Note: before version 9.1.0 of the library you needed to
    // call encodeURIComponent on the argument to the method.
    // No prompt=login: if the user is still signed in to Global Symbols they come
    // straight back. Logging out ends the Global Symbols session too (see logout()).
    this.oauthService.initLoginFlow(targetUrl || this.router.url);
  }

  public logout() {
    // Tell other Board Builder tabs to log out too (see the storage listener).
    try { localStorage.setItem(LOGOUT_SIGNAL_KEY, Date.now().toString()); } catch (e) { /* storage unavailable */ }

    // Revoke the tokens, then go to Global Symbols' end_session_endpoint so its
    // session ends too. Log out locally even if there is no token or revoking fails.
    if (!this.oauthService.getAccessToken()) {
      this.oauthService.logOut();
      return;
    }
    this.oauthService.revokeTokenAndLogout().catch(() => this.oauthService.logOut());
  }
  public refresh() { this.oauthService.silentRefresh(); }
  public hasValidToken() { return this.oauthService.hasValidAccessToken(); }

  // These normally won't be exposed from a service like this, but
  // for debugging it makes sense.
  public get accessToken() { return this.oauthService.getAccessToken(); }
  public get refreshToken() { return this.oauthService.getRefreshToken(); }
  // TODO: Strict type IdentityClaims
  public get identityClaims(): any { return this.oauthService.getIdentityClaims(); }
  public get idToken() { return this.oauthService.getIdToken(); }
  public get logoutUrl() { return this.oauthService.logoutUrl; }
}
