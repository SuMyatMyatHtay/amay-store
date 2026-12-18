import {createRoot} from 'react-dom/client';
import ShopSession from './ShopSession';
import './styles.css';
createRoot(document.getElementById('root')!).render(<ShopSession/>);

if(window.isSecureContext && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'})
    .catch(()=>console.warn('Install support is unavailable in this browser.'));
}
