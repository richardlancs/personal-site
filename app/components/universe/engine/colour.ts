// Colour management for the universe (8 December 2026).
//
// The renderer works in linear light and writes sRGB, unless the browser
// and the display can both show Display P3: then the whole pipeline works
// in linear Display P3 and the canvas is tagged display-p3, so every
// colour stays where it was put and the palette's P3 values reach past
// sRGB. Either way the conversion happens once, at the end (OutputPass:
// tone map, then the transfer function); nothing is gamma-corrected twice.
//
// Why the whole pipeline and not just the canvas tag: three's OutputPass
// applies only the transfer function, not a change of primaries, so an
// sRGB working space written to a display-p3 canvas would oversaturate
// everything. With a P3 working space the primaries match the canvas and
// no matrix is needed. Images are converted by the browser on upload
// (gl.unpackColorSpace); greyscale data maps survive unchanged.
//
// The tone map is Khronos PBR Neutral, compared against ACES and AgX in
// the material lab (docs/universe/chromatic/): it is the one that works
// on any primaries (ACES and AgX convert from sRGB internally) and keeps
// the saturated hues their own hue into the highlights.

import { Color, ColorManagement, LinearSRGBColorSpace, SRGBColorSpace, type WebGLRenderer } from "three";
import { DisplayP3ColorSpace, DisplayP3ColorSpaceImpl, LinearDisplayP3ColorSpace, LinearDisplayP3ColorSpaceImpl } from "three/addons/math/ColorSpaces.js";
import type { Swatch } from "./palette";

ColorManagement.define({ [DisplayP3ColorSpace]: DisplayP3ColorSpaceImpl, [LinearDisplayP3ColorSpace]: LinearDisplayP3ColorSpaceImpl });

let wide = false;

// Can this browser and display show a P3 canvas? `?gamut=srgb` or
// `?gamut=p3` forces it, for comparisons
export function detectWide() {
  const forced = new URLSearchParams(location.search).get("gamut");
  if (forced) return forced === "p3";
  const canTag = typeof WebGL2RenderingContext !== "undefined" && "drawingBufferColorSpace" in WebGL2RenderingContext.prototype;
  return canTag && matchMedia("(color-gamut: p3)").matches;
}

// Call before any Color is made: the working space decides how every
// hex and swatch is read
export function setGamut(p3: boolean) {
  wide = p3;
  ColorManagement.workingColorSpace = p3 ? LinearDisplayP3ColorSpace : LinearSRGBColorSpace;
}

export function setOutput(renderer: WebGLRenderer) {
  renderer.outputColorSpace = wide ? DisplayP3ColorSpace : SRGBColorSpace;
}

export const isWide = () => wide;

// A swatch in the working space: its P3 value on a wide pipeline, its
// sRGB one otherwise; scaled for lights and emission
export function swatch(sw: Swatch, scale = 1) {
  const c = wide ? new Color().setRGB(sw.p3[0], sw.p3[1], sw.p3[2], DisplayP3ColorSpace) : new Color(sw.srgb);
  return c.multiplyScalar(scale);
}

// A neutral or any hex, read as sRGB (the same on either pipeline)
export const hex = (h: string) => new Color(h);
