import {ModuleWithProviders, NgModule} from '@angular/core';
import {AuthConfig, OAuthModule, OAuthModuleConfig, OAuthStorage} from 'angular-oauth2-oidc';
import {authConfig} from '@app/auth.config';
import {HttpClientModule} from '@angular/common/http';
import {AuthService} from '@app/services/auth.service';
import {authModuleConfig} from '@app/auth.module.config';
import {ShouldLoginComponent} from './components/should-login/should-login.component';
import {CommonModule} from '@angular/common';
import {MatCardModule} from '@angular/material/card';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {FlexLayoutModule} from '@angular/flex-layout';
import {MatButtonModule} from '@angular/material/button';
import {RouterModule} from '@angular/router';

// We need a factory since sessionStorage is not available at AOT build time.
// Tokens live in sessionStorage so they are cleared when the browser session ends:
// on a shared PC, closing the browser without logging out must not leave the next
// person signed in as the previous user.
export function storageFactory(): OAuthStorage {
  return sessionStorage;
}

@NgModule({
  imports: [
    HttpClientModule,
    OAuthModule.forRoot(),
    CommonModule,
    MatCardModule,
    MatProgressSpinnerModule,
    FlexLayoutModule,
    MatButtonModule,
    RouterModule,
  ],
  providers: [
    AuthService,
  ],
  declarations: [
    ShouldLoginComponent
  ],
})
export class CoreModule {
  static forRoot(): ModuleWithProviders<CoreModule> {
    return {
      ngModule: CoreModule,
      providers: [
        {provide: AuthConfig, useValue: authConfig},
        {provide: OAuthModuleConfig, useValue: authModuleConfig},
        {provide: OAuthStorage, useFactory: storageFactory},
      ]
    };
  }
}
