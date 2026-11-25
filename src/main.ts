
import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';

import { AppModule } from './app/app.module';
import { environment } from '@env';

if (environment.production) {
  enableProdMode();
}

// console.log('Environment production value:', environment.production);

platformBrowserDynamic().bootstrapModule(AppModule)
  .catch(err => console.error(err));