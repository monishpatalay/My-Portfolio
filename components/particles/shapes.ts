export const shapeNames=['halo','404'] as const;
export type ShapeName=typeof shapeNames[number];
export function bakeShape(name:ShapeName,count:number):Float32Array {
 const result=new Float32Array(count*4);let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const pixels:number[]=[];
 if(name==='404'&&typeof document!=='undefined'){const c=document.createElement('canvas');c.width=1000;c.height=400;const ctx=c.getContext('2d')!;ctx.fillStyle='white';ctx.textAlign='center';ctx.font='700 140px Inter, sans-serif';ctx.fillText('404',500,270);const data=ctx.getImageData(0,0,1000,400).data;for(let y=0;y<400;y+=2)for(let x=0;x<1000;x+=2)if(data[(y*1000+x)*4+3]>100)pixels.push(x,y);}
 for(let i=0;i<count;i++){let x=0,y=0,z=(random()-.5)*.12;
 if(pixels.length){const j=Math.floor(random()*pixels.length/2)*2;x=(pixels[j]/1000-.5)*6;y=(.5-pixels[j+1]/400)*2.4;}
 else{x=(random()-.5)*9;y=(random()-.5)*5;z=-2.5-random()*2;}
 result[i*4]=x;result[i*4+1]=y;result[i*4+2]=z;result[i*4+3]=random();}
 return result;
}
