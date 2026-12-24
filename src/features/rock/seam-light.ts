export const seamColour = /* glsl */ `
  float wet=clamp(ore.b+.19*(1.-vGeology.x)-.52*chip,0.,1.);
  float fine=1.-smoothstep(2.1,5.4,distanceOut);
  float detail=1.-smoothstep(.5,1.7,distanceOut);
  float open=smoothstep(.68,.97,vGeology.x);
  vec2 fall=vec2(.57*vPoint.x+.31*vPoint.z+.041*chip,.047*vPoint.y);
  vec4 run=textureGrad(weather,fall+vec2(.27,.61),dFdx(fall)*vec2(.75,9.),dFdy(fall)*vec2(.75,9.));
  float rill=smoothstep(.37,.65,run.b);
  vec2 drift=sin(vPoint.xy*mat2(.23,-.14,-.11,.29)+vec2(1.1,.4));
  vec2 swell=sin(vec2(dot(vPoint,vec3(1.27,.52,.94)),dot(vPoint,vec3(-.71,1.09,.46)))+vec2(.1,1.8)+1.6*(ore.g-.5)+2.1*drift);
  float polish=open*smoothstep(-.42,.61,swell.y-.74*swell.x+1.7*chip-1.3*(ore.b-.24));
  float apron=smoothstep(-.12,.62,.36*swell.x+.2*swell.y+.17*(drift.x-.7)+.96*(ore.g-.5)+.4*(run.b-.5)+.16*chip);
  float coarse=smoothstep(.33,.71,ore.g+.46*(rind.a-.2)-.21*swell.y);
  float peppered=max((1.-.86*polish)*coarse,(.17+.27*coarse)*fine+(.17+.06*coarse)*detail);
  float stain=sqrt(ore.r)*(.26+1.02*rill-.5*chip);
  float shed=smoothstep(.57,.74,run.b+.13*swell.x-.07*swell.y)*(1.-smoothstep(.12,.41,ore.g-.3*run.a));
  float water=smoothstep(.19,.62,stain+.27*shed+.11*wet*wet)*(1.-.35*smoothstep(.1,.7,stoneNormal.y));
  vec2 strike=vec2(dot(vPoint,vec3(.41,.89,-.37)),dot(vPoint,vec3(.61,-.72,.33)))+vec2(.17,-.13)*swell.yx+vec2(.19,-.14)*ore.g+.024*chip;
  vec2 across=abs(fract(strike*vec2(.437,.291)+vec2(.36,.71))-.5)/vec2(.437,.291)+.0035*grit*fine;
  vec2 vein=smoothstep(vec2(-.12,.04),vec2(.58,.72),vec2(swell.x,-swell.y)+.9*(vec2(ore.g,run.b)-.5));
  vec2 thick=vec2(.0092,.0061)*(.45+1.3*rind.b)*vein;
  vec2 sill=thick/(thick+.0011*distanceOut)*(1.-smoothstep(thick*.82,thick*1.06+.0012*distanceOut,across));
  float feldspar=max(sill.x,sill.y)*(1.-.94*water);
  float skin=smoothstep(.73,.9,rind.a+.34*wet-.3*chip)*smoothstep(.38,.7,wet);
  vec3 rock=mix(vec3(.489,.511,.525),vec3(.612,.58,.508),smoothstep(.34,.7,ore.g+.33*(run.a-.2)+.3*chip));
  rock=mix(rock,vec3(.597,.459,.281),apron*.84);
  rock=mix(rock,vec3(.43,.335,.213),smoothstep(.06,.34,stain)*.36);
  rock*=mix(vec3(1.),bed*3.06,.34);
  rock=mix(rock,vec3(.068,.074,.083),water*.88);
  rock=mix(rock,vec3(.79,.775,.738),feldspar*.82);
  rock*=clamp(1.+.38*(bed.g-.34)+(.87-.49*polish)*chip,.46,1.36);
  rock*=clamp(1.+mix(.39,1.06,peppered)*grit,.3,1.6);
  float clean=(1.-.7*feldspar)*(1.-.6*water);
  float smoky=1.-smoothstep(mix(.12,.24,detail),mix(.27,.36,detail),fleck.b);
  float biotite=mix(1.,smoothstep(.49,.63,rind.b+.24*(peppered-.5)),detail);
  float spar=smoothstep(mix(.61,.65,detail),mix(.83,.73,detail),fleck.b);
  rock*=mix(vec3(1.),vec3(.6,.635,.68),smoky*(1.-biotite)*(.45+.55*peppered)*clean);
  rock=mix(rock,vec3(.8,.787,.755),spar*peppered*(.14+.5*detail)*clean);
  rock=mix(rock,vec3(.066,.067,.071),smoky*biotite*min(.92,(peppered*(.3+.42*fine)+.6*detail)*clean));
  rock*=(1.+.06*polish-.17*wet*wet)*(1.-.24*skin);
  float crystal=smoothstep(.56,.77,fleck.b)*(.55+.45*fine)*(1.-.52*polish)*(1.-.8*skin);
`

export const seamGrowth = /* glsl */ `
  float refuge=smoothstep(.2,.62,1.-vGeology.x+.31*wet);
  float damp=smoothstep(.36,.71,wet)*smoothstep(-.12,.34,stoneNormal.y);
  float crusted=smoothstep(.34,.62,.41*ore.g+.7*ore.r+.35*(1.-polish)+.09*swell.x);
  edge+=vec2(.08,.13)*smoothstep(vec2(.02),vec2(.2),cover);
  plants=smoothstep(vec2(-.038,-.082),vec2(.043,.075),edge)*smoothstep(vec2(0.),vec2(.12),cover);
  plants*=smoothstep(vec2(.19),vec2(.37),spores.rg)*(1.-smoothstep(7.,18.,distanceOut))*(1.-.7*polish);
  plants*=mix(vec2(crusted,max(refuge,damp)),vec2(1.),smoothstep(vec2(.34),vec2(.92),cover));
  float dark=smoothstep(.31,.52,wet+.5*water+.12*swell.y);
  crust=mix(vec3(.335,.138,.034),vec3(.348,.247,.083),smoothstep(.34,.7,rind.b+.3*fleck.b-.13));
  crust=mix(crust,mix(vec3(.036,.041,.04),vec3(.163,.181,.132),smoothstep(.36,.78,rind.a)),dark);
  crust+=vec3(.063,.06,.047)*(1.-smoothstep(.02,.09,edge.x));
  cushion=mix(vec3(.034,.046,.018),vec3(.207,.223,.064),smoothstep(-.06,.24,edge.y));
  cushion=mix(cushion,vec3(.153,.177,.103),.6*smoothstep(.4,.74,rind.a));
  rock=mix(bare,crust*fibre,plants.x*.84);
  rock=mix(rock,cushion*fibre,plants.y*.93);
`

export const seamNormal = /* glsl */ `
  n=(.29-.1*polish)*n+spall*(.76-.37*polish)+vec3(hairline*.41*(1.-.7*polish),0.)*weights.z
    +grainSlope*mix(1.21+.51*fine,.36+.29*detail,polish);
  roughnessFactor=clamp(.43+.5*top.b-.36*crystal-.13*polish+.15*skin-.09*water+chalk*.14,.32,.99);
`

export const seamBounce = /* glsl */ `
  vec3 sky=mix(vec3(.142,.121,.103),vec3(.077,.133,.201),smoothstep(-.56,.66,stoneNormal.y));
  vec3 buried=rock*vec3(.23,.21,.19)*max(0.,1.-occlusion);
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*(sky*occlusion+buried);
  reflectedLight.indirectSpecular*=clamp(occlusion,.16,1.);
`
