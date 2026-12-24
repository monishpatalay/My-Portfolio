import {setConsoleFunction} from 'three';
// react-three-fiber (up to 9.8.2, the newest) still creates a THREE.Clock, which three now calls deprecated on
// every page load. Nothing here can change that, so that one notice is dropped; everything else three says is
// logged as usual. Remove this file once react-three-fiber moves to THREE.Timer.
setConsoleFunction((type,message,...params)=>{
 if(type==='warn'&&String(message).startsWith('THREE.Clock:'))return;
 console[type](message,...params);
});
