import {TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
import {OAuthService} from 'angular-oauth2-oidc';
import {Subject} from 'rxjs';

import {AuthService, LOGOUT_SIGNAL_KEY} from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let oauth: jasmine.SpyObj<OAuthService>;

  beforeEach(() => {
    oauth = jasmine.createSpyObj<OAuthService>('OAuthService', [
      'initLoginFlow', 'logOut', 'revokeTokenAndLogout', 'getAccessToken', 'hasValidAccessToken',
      'setupAutomaticSilentRefresh', 'loadUserProfile', 'loadDiscoveryDocument', 'tryLogin', 'silentRefresh',
    ]);
    (oauth as any).events = new Subject();
    oauth.hasValidAccessToken.and.returnValue(false);

    TestBed.configureTestingModule({
      providers: [
        {provide: OAuthService, useValue: oauth},
        {provide: Router, useValue: {url: '/boardsets', navigateByUrl: jasmine.createSpy('navigateByUrl')}},
      ],
    });
    service = TestBed.inject(AuthService);
  });

  afterEach(() => localStorage.removeItem(LOGOUT_SIGNAL_KEY));

  it('lets a user still signed in to Global Symbols log in without a password', () => {
    service.login();

    expect(oauth.initLoginFlow).toHaveBeenCalledWith('/boardsets');
  });

  it('revokes tokens and ends the Global Symbols session on logout', () => {
    oauth.getAccessToken.and.returnValue('token');
    oauth.revokeTokenAndLogout.and.returnValue(Promise.resolve());

    service.logout();

    expect(oauth.revokeTokenAndLogout).toHaveBeenCalled();
    expect(localStorage.getItem(LOGOUT_SIGNAL_KEY)).toBeTruthy();
  });

  it('still logs out when revoking the tokens fails', async () => {
    oauth.getAccessToken.and.returnValue('token');
    oauth.revokeTokenAndLogout.and.returnValue(Promise.reject('network'));

    service.logout();
    await Promise.resolve();
    await Promise.resolve();

    expect(oauth.logOut as jasmine.Spy).toHaveBeenCalledWith();
  });

  it('still logs out when there is no access token', () => {
    oauth.getAccessToken.and.returnValue(null);

    service.logout();

    expect(oauth.revokeTokenAndLogout).not.toHaveBeenCalled();
    expect(oauth.logOut as jasmine.Spy).toHaveBeenCalledWith();
  });

  it('logs this tab out locally when another tab logs out', () => {
    window.dispatchEvent(new StorageEvent('storage', {key: LOGOUT_SIGNAL_KEY, newValue: '1'}));

    expect(oauth.logOut as jasmine.Spy).toHaveBeenCalledWith(true);
  });

  it('still tries a silent login when the address holds an old login code', async () => {
    oauth.loadDiscoveryDocument.and.resolveTo({} as any);
    oauth.tryLogin.and.rejectWith(new Error('invalid_nonce_in_state'));
    oauth.silentRefresh.and.resolveTo({} as any);
    let done = false;
    service.isDoneLoading$.subscribe(d => done = d);

    await service.runInitialLoginSequence();

    expect(oauth.silentRefresh).toHaveBeenCalled();
    expect(done).toBe(true);
  });

  describe('silent login', () => {
    const nonceFailure = {type: 'silent_refresh_error', reason: {type: 'invalid_nonce_in_state'}};
    const loginRequired = {type: 'silent_refresh_error', reason: {type: 'code_error', params: {error: 'login_required'}}};

    beforeEach(() => {
      oauth.loadDiscoveryDocument.and.resolveTo({} as any);
      oauth.tryLogin.and.resolveTo(true);
    });

    afterEach(() => delete (document as any).prerendering);

    it('tries once more when the answer fails the nonce check', async () => {
      oauth.silentRefresh.and.returnValues(Promise.reject(nonceFailure), Promise.resolve({} as any));

      await service.runInitialLoginSequence();

      expect(oauth.silentRefresh).toHaveBeenCalledTimes(2);
    });

    it('tries only once more', async () => {
      oauth.silentRefresh.and.returnValue(Promise.reject(nonceFailure));
      let done = false;
      service.isDoneLoading$.subscribe(d => done = d);

      await service.runInitialLoginSequence();

      expect(oauth.silentRefresh).toHaveBeenCalledTimes(2);
      expect(done).toBe(true);
    });

    it('does not retry when the user is not signed in to Global Symbols', async () => {
      oauth.silentRefresh.and.returnValue(Promise.reject(loginRequired));

      await service.runInitialLoginSequence();

      expect(oauth.silentRefresh).toHaveBeenCalledTimes(1);
    });

    it('waits until a prerendered page is shown before logging in', async () => {
      Object.defineProperty(document, 'prerendering', {value: true, configurable: true});
      oauth.silentRefresh.and.resolveTo({} as any);

      const sequence = service.runInitialLoginSequence();
      await Promise.resolve();
      expect(oauth.loadDiscoveryDocument).not.toHaveBeenCalled();

      delete (document as any).prerendering;
      document.dispatchEvent(new Event('prerenderingchange'));
      await sequence;

      expect(oauth.loadDiscoveryDocument).toHaveBeenCalled();
    });
  });
});
