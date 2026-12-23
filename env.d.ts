interface ImportMetaEnv {
  readonly APP_VERSION: string;
  /** '1' in the moving build for the old address (spec 053). */
  readonly MOVING: string;
  /** The new address, ending in `/`. */
  readonly MOVE_TO: string;
  /** Comma-separated origins of the moving build, accepted by the new address. */
  readonly MOVE_FROM: string;
}
