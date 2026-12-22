export const EYE_HEIGHT=2.75, REST_PITCH=-.022
export const MOUSE_GAIN=.00145
const limit=Math.PI/10
export const clampPitch=pitch=>Math.max(-limit,Math.min(limit,pitch))

// Near the reticle, projected motion is proportional to 1 / tan(vertical FOV / 2).
const halfField=fov=>Math.tan(fov*Math.PI/360)
export const zoomScale=fov=>halfField(fov)/halfField(62)
export const touchGain=(height,fov)=>2*halfField(fov)/height
export const scopeScale=(lens,sensitivity)=>1+lens*(sensitivity-1)
