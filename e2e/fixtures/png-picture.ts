/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inflateSync } from "node:zlib";

// An 8-bit RGB or RGBA PNG: the size its header holds, after its 8-byte signature and the IHDR chunk's length and type, and its pixels.
export class PngPicture {
  private static readonly SIGNATURE: string = "89504e470d0a1a0a";
  private static readonly BIT_DEPTH: number = 8;
  private static readonly RGB: number = 2;
  private static readonly RGBA: number = 6;

  public readonly width: number;
  public readonly height: number;
  private readonly bytes: Buffer;

  public constructor(bytes: Buffer) {
    if (bytes.subarray(0, 8).toString("hex") !== PngPicture.SIGNATURE)
      throw new Error("The image isn't a PNG.");
    this.bytes = bytes;
    this.width = bytes.readUInt32BE(16);
    this.height = bytes.readUInt32BE(20);
  }

  // The red, green and blue of a pixel, from the IDAT chunks inflated and the rows unfiltered down to the pixel's.
  public pixelAt(x: number, y: number): readonly number[] {
    const bytes = this.bytes;
    const [depth = 0, colour = 0] = [bytes[24], bytes[25]];
    if (depth !== PngPicture.BIT_DEPTH || ![PngPicture.RGB, PngPicture.RGBA].includes(colour))
      throw new Error("The PNG isn't 8-bit RGB or RGBA.");
    const channels = colour === PngPicture.RGBA ? 4 : 3;
    const parts: Buffer[] = [];
    for (let at = 8; at < bytes.length; at += 12 + bytes.readUInt32BE(at))
      if (bytes.toString("latin1", at + 4, at + 8) === "IDAT")
        parts.push(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
    const raw = inflateSync(Buffer.concat(parts));
    const stride = this.width * channels;
    let above = new Uint8Array(stride);
    let row = new Uint8Array(stride);
    for (let line = 0; line <= y; line++) {
      const filter = raw[line * (stride + 1)] ?? 0;
      row = new Uint8Array(stride);
      for (let i = 0; i < stride; i++) {
        const value = raw[line * (stride + 1) + 1 + i] ?? 0;
        const left = i >= channels ? row[i - channels] ?? 0 : 0;
        const up = above[i] ?? 0;
        const corner = i >= channels ? above[i - channels] ?? 0 : 0;
        const guess = left + up - corner;
        const [toLeft, toUp, toCorner] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
        const paeth = toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
        const predictor = [0, left, up, (left + up) >> 1, paeth][filter] ?? 0;
        row[i] = (value + predictor) & 0xff;
      }
      above = row;
    }
    return Array.from(row.subarray(x * channels, x * channels + 3));
  }
}
