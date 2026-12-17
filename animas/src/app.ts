import type { SceneInfo } from './scene';

/** What one diorama app brings to the shared engine: its name and its scenes. */
export interface AppConfig {
  /** Shown in the tab title after the scene's name, and in failure messages. */
  name: string;
  scenes: SceneInfo[];
  /** The scene a first visit opens on. */
  defaultScene: string;
}
