import {
  safeUrl
}
from '../registry/validate.js';
export async function openResource(url){
  if(!safeUrl(url))throw new Error('Недопустимая ссылка');
  if(window.Capacitor?.isNativePlatform()){
    const {
      InAppBrowser,DefaultSystemBrowserOptions
    }
    =await import('@capacitor/inappbrowser');
    await InAppBrowser.openInSystemBrowser({
      url,options:DefaultSystemBrowserOptions
    });
  }
  else{
    window.open(url,'_blank','noopener,noreferrer');
  }
}
