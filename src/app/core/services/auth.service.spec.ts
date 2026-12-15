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
      'setupAutomaticSilentRefresh', 'loadUserProfile',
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
});
