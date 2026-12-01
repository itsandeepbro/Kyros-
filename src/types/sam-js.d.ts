declare module 'sam-js' {
  export interface SamJsOptions {
    debug?: boolean;
    pitch?: number;
    speed?: number;
    mouth?: number;
    throat?: number;
    phonetic?: boolean;
    singmode?: boolean;
  }

  export default class SamJs {
    constructor(options?: SamJsOptions);
    speak(text: string): Promise<boolean>;
    download(text: string): void;
    buf8(text: string): Uint8Array | false;
    buf32(text: string): Float32Array | false;
  }
}
