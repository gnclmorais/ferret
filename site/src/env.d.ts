/// <reference types="google.maps" />

interface ImportMetaEnv {
  /** Browser-side Google Maps key. It ends up in the public JavaScript, so restrict it by website. */
  readonly PUBLIC_GOOGLE_MAPS_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
