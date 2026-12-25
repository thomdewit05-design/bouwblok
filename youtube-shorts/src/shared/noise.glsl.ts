// Eenvoudige 3D-waarderuis met zachte overgangen
export const NOISE = `
float n_h(vec3 p){ p=fract(p*.3183099+vec3(.1,.17,.13)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n_v(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(n_h(i),n_h(i+vec3(1,0,0)),f.x),mix(n_h(i+vec3(0,1,0)),n_h(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(n_h(i+vec3(0,0,1)),n_h(i+vec3(1,0,1)),f.x),mix(n_h(i+vec3(0,1,1)),n_h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float n_fbm(vec3 p){ return n_v(p)*.55+n_v(p*2.03+7.)*.28+n_v(p*4.1+3.)*.17; }
`;
