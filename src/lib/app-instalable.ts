/**
 * El navegador ofrece instalar una sola vez, apenas carga la página (a veces antes de que React arranque).
 * Este script va en <head> y guarda ese ofrecimiento en window para usarlo cuando la persona toque el botón.
 */
export const SCRIPT_CAPTURA = `window.__avisoInstalar=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__avisoInstalar=e;dispatchEvent(new Event('gc-instalar'))});addEventListener('appinstalled',function(){window.__avisoInstalar=null;dispatchEvent(new Event('gc-instalar'))});`
