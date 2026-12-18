import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {copyFileSync} from 'node:fs';

const here=path=>fileURLToPath(new URL(path,import.meta.url));
export default defineConfig({
 root:here('./'),publicDir:false,envDir:false,
 resolve:{alias:[{find:/^\.\/(offline|InstallApp)$/,replacement:here('./static-only.ts')}]},
 plugins:[react(),{
  name:'static-demo-only',
  generateBundle(_,bundle){
   for(const item of Object.values(bundle)){
    if(item.type!=='chunk')continue;
    for(const id of Object.keys(item.modules)){
     if(/\/(server|api)\/|\/src\/(ShopSession|offline|InstallApp)\.tsx?$/.test(id))
      this.error('Private module in public demo: '+id);
    }
   }
  },
  closeBundle(){
   for(const file of ['favicon.svg','shop-180.png','myanmar-regular.ttf','myanmar-bold.ttf','FONT-LICENSE.txt'])
    copyFileSync(here('../public/'+file),here('dist/'+file));
  }
 }]
});
