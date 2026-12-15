import {TestBed} from '@angular/core/testing';
import {Router, RouterStateSnapshot, UrlTree} from '@angular/router';
import {RouterTestingModule} from '@angular/router/testing';
import {Observable, ReplaySubject} from 'rxjs';

import {AuthGuard} from './auth.guard';
import {AuthService} from '@app/services/auth.service';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let router: Router;
  let isDoneLoading$: ReplaySubject<boolean>;
  let hasValidToken: jasmine.Spy;
  const state = {url: '/boardsets'} as RouterStateSnapshot;

  beforeEach(() => {
    isDoneLoading$ = new ReplaySubject<boolean>();
    hasValidToken = jasmine.createSpy('hasValidToken').and.returnValue(false);

    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        {provide: AuthService, useValue: {isDoneLoading$, hasValidToken}},
      ],
    });
    guard = TestBed.inject(AuthGuard);
    router = TestBed.inject(Router);
  });

  function result(): boolean | UrlTree | undefined {
    let value: boolean | UrlTree | undefined;
    (guard.canActivate(null as any, state) as Observable<boolean | UrlTree>).subscribe(v => value = v);
    return value;
  }

  it('waits for the initial login before deciding', () => {
    let value: boolean | UrlTree | undefined;
    (guard.canActivate(null as any, state) as Observable<boolean | UrlTree>).subscribe(v => value = v);
    expect(value).toBeUndefined();

    // The silent login in a new tab finishes and gets a token.
    hasValidToken.and.returnValue(true);
    isDoneLoading$.next(true);

    expect(value).toBe(true);
  });

  it('sends the user home to log in when there is still no token', () => {
    isDoneLoading$.next(true);

    const value = result();

    expect(value instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(value as UrlTree)).toBe('/?loginRequired=true&returnUrl=%2Fboardsets');
  });
});
