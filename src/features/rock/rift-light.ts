export const riftColour = /* glsl */ `
  vec2 site=(vPoint.xy*100.+vec2(300.5,250.5))/vec2(601.,901.);
  vec2 limit=abs(site-.5);
  float field=1.-smoothstep(.397,.5,max(limit.x,limit.y));
  vec3 bank=vec3(.36*smoothstep(.63,1.,vGeology.z),.31+.38*vGeology.y,.09+.28*vGeology.z);
  vec3 ore=mix(bank,texture2D(minerals,site).rgb,field);
  float chip=rind.b-.51;
  float grit=fleck.b-.49;
  float wet=clamp(ore.b+.21*(1.-vGeology.x)-.6*chip,0.,1.);
  float polish=smoothstep(.64,1.,vGeology.x)*smoothstep(.02,.76,stoneNormal.y);
  float fine=1.-smoothstep(2.4,5.8,distanceOut);
  float fracture=mix(.27,texture2D(veins,v.xy).g,weights.z);
  float pale=smoothstep(.56,.86,ore.g+.45*chip+.11*grit);
  float diorite=max(0.,-vGeology.y)*clamp(.93-.72*chip-.23*grit-.29*polish,.18,1.);
  float mica=smoothstep(.44,.88,.76-ore.g+.27*vGeology.y-.53*chip-.13*grit);
  float iron=smoothstep(.058,.76,ore.r*(1.12-.36*chip-.29*grit)+.18*wet*wet);
  float skin=smoothstep(.72,.88,rind.a+.37*wet-.28*chip-.1*grit)*(1.-polish);
  vec3 rock=mix(vec3(.225,.239,.253),vec3(.105,.123,.144),mica);
  rock=mix(rock,vec3(.397,.378,.349),pale*.8);
  rock=mix(rock,vec3(.314,.149,.052),iron*(.87-.41*polish));
  rock=mix(rock,vec3(.047,.053,.061),diorite);
  rock=mix(rock,mix(vec3(.066,.074,.048),vec3(.236,.233,.153),smoothstep(.73,.96,rind.a)),skin*.86);
  rock*=clamp(1.+.54*(bed.g-.34)+.8*(fracture-.27)+.91*chip,.39,1.52);
  rock*=.58+.42*smoothstep(.049,.20,min(fracture,rind.b));
  rock*=clamp(1.+(1.42+.25*mica)*grit,.22,1.79);
  rock*=1.+.15*polish-.26*wet*wet;
  float crystal=smoothstep(.56,.77,fleck.b)*(.55+.45*fine)*(1.-.84*skin);
`

export const riftNormal = /* glsl */ `
  n=(.29-.11*polish)*n+spall*.76+vec3(hairline*.41,0.)*weights.z+grainSlope*(1.21+.51*fine);
  roughnessFactor=clamp(.41+.52*top.b-.39*crystal-.1*polish+.17*skin+chalk*.14,.32,.99);
`

export const riftBounce = /* glsl */ `
  vec3 sky=mix(vec3(.162,.114,.081),vec3(.079,.133,.194),smoothstep(-.56,.66,stoneNormal.y));
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*sky*occlusion;
  reflectedLight.indirectSpecular*=clamp(occlusion,.16,1.);
`
