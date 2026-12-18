import Phaser from 'phaser';
import { ArmorVisual, PlayerClass, WeaponVisual } from '../types';

/**
 * V2.0 Asset Atlas & Raster Resource Registry
 * Centralizes loading and lookup of extracted raster terrain materials,
 * isometric buildings, vegetation/props, 4x4 8-direction character sprite sheets,
 * 8-direction elite monster sheets, VFX sheets, and high-res UI icons.
 */

export const V2_BUILDING_TEXTURE_MAP: Record<string, string> = {
  武器店: 'bldg_v2_forge_hall',
  铁匠铺: 'bldg_v2_weapon_shop',
  药店: 'bldg_v2_potion_shop',
  服装店: 'bldg_v2_armor_shop',
  书店: 'bldg_v2_book_tower',
  杂货店: 'bldg_v2_market_barn',
  仓库: 'bldg_v2_tavern',
  house: 'bldg_v2_inn_house',
  shop: 'bldg_v2_market_barn',
  tower: 'bldg_v2_book_tower',
  temple: 'bldg_v2_chapel',
};

// Maps Marfa's 8 isometric directions (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
// to the exact row indices verified in /public/assets/v2/sprites/orc_elite_8dir.png
export const ORC_ELITE_ROW_FOR_DIR: readonly number[] = [1, 2, 0, 5, 4, 6, 7, 3];

export const V2_MATERIAL_FILES: Record<string, string> = {
  v2_ter_grass: '/assets/v2/terrain/grass_meadow.png',
  v2_ter_dirt: '/assets/v2/terrain/dirt_road.png',
  v2_ter_cobble: '/assets/v2/terrain/cobble_plaza.png',
  v2_ter_plank: '/assets/v2/terrain/oak_planks.png',
  v2_ter_courtyard: '/assets/v2/terrain/courtyard_carved.png',
  v2_mat_cobble: '/assets/v2/tiles/mat_cobble.png',
  v2_mat_moss_stone: '/assets/v2/tiles/mat_moss_stone.png',
  v2_mat_wood_oak: '/assets/v2/tiles/mat_wood_oak.png',
  v2_mat_plank: '/assets/v2/tiles/mat_plank.png',
  v2_mat_sand_dirt: '/assets/v2/tiles/mat_sand_dirt.png',
};

export const V2_BUILDING_FILES: Record<string, string> = {
  bldg_v2_forge_hall: '/assets/v2/buildings/bldg_forge_hall.png',
  bldg_v2_weapon_shop: '/assets/v2/buildings/bldg_weapon_shop.png',
  bldg_v2_potion_shop: '/assets/v2/buildings/bldg_potion_shop.png',
  bldg_v2_armor_shop: '/assets/v2/buildings/bldg_armor_shop.png',
  bldg_v2_book_tower: '/assets/v2/buildings/bldg_book_tower.png',
  bldg_v2_inn_house: '/assets/v2/buildings/bldg_inn_house.png',
  bldg_v2_chapel: '/assets/v2/buildings/bldg_chapel.png',
  bldg_v2_market_barn: '/assets/v2/buildings/bldg_market_barn.png',
  bldg_v2_cottage: '/assets/v2/buildings/bldg_cottage.png',
  bldg_v2_tavern: '/assets/v2/buildings/bldg_tavern.png',
  bldg_v2_smelter: '/assets/v2/buildings/bldg_smelter.png',
};

export const V2_PROP_FILES: Record<string, string> = {
  prop_v2_fountain: '/assets/v2/props/fountain_stone.png',
  v2_prop_tree_ginkgo: '/assets/v2/vegetation/tree_ginkgo.png',
  v2_prop_tree_pine: '/assets/v2/vegetation/tree_pine.png',
  v2_prop_rock_1: '/assets/v2/vegetation/rock_boulder_1.png',
  v2_prop_rock_2: '/assets/v2/vegetation/rock_boulder_2.png',
  v2_prop_stall: '/assets/v2/vegetation/stall_market.png',
  v2_prop_lantern: '/assets/v2/vegetation/lantern_post.png',
  v2_prop_anvil_crates: '/assets/v2/vegetation/anvil_crates.png',
};

export const V2_NPC_FILES: Record<string, string> = {
  v2_npc_veteran: '/assets/v2/npcs/npc_veteran.png',
  v2_npc_merchant: '/assets/v2/npcs/npc_merchant.png',
  v2_npc_guard: '/assets/v2/npcs/npc_guard.png',
  v2_npc_scholar: '/assets/v2/npcs/npc_scholar.png',
};

export const V2_MONSTER_FILES: Record<string, string> = {
  v2_mon_scarecrow: '/assets/v2/monsters/mon_scarecrow.png',
  v2_mon_rakecat: '/assets/v2/monsters/mon_rakecat.png',
  v2_mon_deer: '/assets/v2/monsters/mon_deer.png',
  v2_mon_chicken: '/assets/v2/monsters/mon_chicken.png',
};

export interface V2SpritesheetDef {
  key: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
}

export const V2_SPRITESHEETS: V2SpritesheetDef[] = [
  { key: 'v2_char_warrior_starter', url: '/assets/v2/characters/warrior_starter_4x4.png', frameWidth: 256, frameHeight: 256 },
  { key: 'v2_char_warrior_armored', url: '/assets/v2/characters/warrior_armored_4x4.png', frameWidth: 256, frameHeight: 256 },
  { key: 'v2_orc_elite', url: '/assets/v2/sprites/orc_elite_8dir.png', frameWidth: 112, frameHeight: 112 },
  { key: 'v2_combat_bursts', url: '/assets/v2/vfx/combat_bursts.png', frameWidth: 192, frameHeight: 192 },
  { key: 'v2_magic_fire_ring', url: '/assets/v2/vfx/magic_fire_ring.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_ice_flame', url: '/assets/v2/vfx/magic_ice_flame.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_ice_vortex', url: '/assets/v2/vfx/magic_ice_vortex.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_lightning_orb', url: '/assets/v2/vfx/magic_lightning_orb.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_blood_ring', url: '/assets/v2/vfx/magic_blood_ring.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_poison_splash', url: '/assets/v2/vfx/magic_poison_splash.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_arcane_orb', url: '/assets/v2/vfx/magic_arcane_orb.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_fire_orb', url: '/assets/v2/vfx/magic_fire_orb.png', frameWidth: 128, frameHeight: 128 },
  { key: 'v2_magic_slash_waves', url: '/assets/v2/vfx/magic_slash_waves.png', frameWidth: 128, frameHeight: 64 },
];

export interface CharFrameSpec {
  frame: number;
  flipX: boolean;
}

// Verified cell directions on extracted 4x4 256x256 atlases (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
const STARTER_IDLE_BY_DIR: readonly CharFrameSpec[] = [
  { frame: 0, flipX: false }, // N
  { frame: 0, flipX: true },  // NE
  { frame: 6, flipX: true },  // E
  { frame: 5, flipX: false }, // SE
  { frame: 4, flipX: false }, // S
  { frame: 5, flipX: true },  // SW (mirrored clean SE frame; frame 7 has double-sword artifact)
  { frame: 6, flipX: false }, // W
  { frame: 0, flipX: false }, // NW
];

const STARTER_WALK_BY_DIR: readonly CharFrameSpec[] = [
  { frame: 8, flipX: false },  // N
  { frame: 8, flipX: true },   // NE
  { frame: 11, flipX: false }, // E
  { frame: 9, flipX: false },  // SE
  { frame: 12, flipX: false }, // S
  { frame: 15, flipX: false }, // SW
  { frame: 14, flipX: false }, // W
  { frame: 8, flipX: false },  // NW
];

const ARMORED_IDLE_BY_DIR: readonly CharFrameSpec[] = [
  { frame: 0, flipX: false }, // N
  { frame: 3, flipX: false }, // NE
  { frame: 2, flipX: false }, // E
  { frame: 1, flipX: false }, // SE
  { frame: 4, flipX: false }, // S
  { frame: 5, flipX: false }, // SW
  { frame: 2, flipX: true },  // W
  { frame: 6, flipX: false }, // NW
];

const ARMORED_WALK_BY_DIR: readonly CharFrameSpec[] = [
  { frame: 8, flipX: false },  // N
  { frame: 15, flipX: true },  // NE
  { frame: 10, flipX: false }, // E
  { frame: 9, flipX: false },  // SE
  { frame: 12, flipX: false }, // S
  { frame: 13, flipX: true },  // SW
  { frame: 10, flipX: true },  // W
  { frame: 15, flipX: false }, // NW
];

export class AssetAtlasManager {
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public queuePreload() {
    const load = this.scene.load;
    const queueMap = (rec: Record<string, string>) => {
      for (const [key, url] of Object.entries(rec)) {
        if (!this.scene.textures.exists(key)) load.image(key, url);
      }
    };
    queueMap(V2_MATERIAL_FILES);
    queueMap(V2_BUILDING_FILES);
    queueMap(V2_PROP_FILES);
    queueMap(V2_NPC_FILES);
    queueMap(V2_MONSTER_FILES);

    for (const ss of V2_SPRITESHEETS) {
      if (!this.scene.textures.exists(ss.key)) {
        load.spritesheet(ss.key, ss.url, {
          frameWidth: ss.frameWidth,
          frameHeight: ss.frameHeight,
        });
      }
    }
  }

  public registerAnimations() {
    // Enable crisp smooth LINEAR filtering on all semi-realistic V2 raster assets
    const linearKeys = [
      ...Object.keys(V2_MATERIAL_FILES),
      ...Object.keys(V2_BUILDING_FILES),
      ...Object.keys(V2_PROP_FILES),
      ...Object.keys(V2_NPC_FILES),
      ...Object.keys(V2_MONSTER_FILES),
      ...V2_SPRITESHEETS.map((s) => s.key),
    ];
    for (const key of linearKeys) {
      if (this.scene.textures.exists(key)) {
        this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }

    const anims = this.scene.anims;
    const makeSheetAnim = (key: string, texKey: string, start: number, end: number, frameRate: number, repeat = 0) => {
      if (anims.exists(key) || !this.scene.textures.exists(texKey)) return;
      anims.create({
        key,
        frames: anims.generateFrameNumbers(texKey, { start, end }),
        frameRate,
        repeat,
      });
    };

    makeSheetAnim('vfx_fire_ring_play', 'v2_magic_fire_ring', 0, 15, 28, 0);
    makeSheetAnim('vfx_ice_flame_play', 'v2_magic_ice_flame', 0, 15, 24, 0);
    makeSheetAnim('vfx_ice_vortex_play', 'v2_magic_ice_vortex', 0, 15, 26, 0);
    makeSheetAnim('vfx_lightning_orb_play', 'v2_magic_lightning_orb', 0, 15, 32, 0);
    makeSheetAnim('vfx_blood_ring_play', 'v2_magic_blood_ring', 0, 15, 26, 0);
    makeSheetAnim('vfx_poison_splash_play', 'v2_magic_poison_splash', 0, 15, 24, 0);
    makeSheetAnim('vfx_arcane_orb_play', 'v2_magic_arcane_orb', 0, 15, 26, 0);
    makeSheetAnim('vfx_fire_orb_play', 'v2_magic_fire_orb', 0, 15, 26, 0);
  }

  public hasTexture(key: string): boolean {
    return this.scene.textures.exists(key);
  }

  public getSourceImage(key: string): CanvasImageSource | null {
    if (!this.scene.textures.exists(key)) return null;
    const tex = this.scene.textures.get(key);
    const src = tex?.getSourceImage() as CanvasImageSource | undefined;
    return src || null;
  }

  /**
   * Resolves whether an actor uses a real V2 4x4 raster sheet (starter tunic vs steel plate armor).
   */
  public resolvePlayerCharSheet(
    playerClass: PlayerClass,
    armor: ArmorVisual,
    weapon: WeaponVisual
  ): string | null {
    if (playerClass !== 'warrior') return null;
    const isUpgradedArmor = armor !== 'cloth';
    const isSteelWeapon = weapon !== 'none' && weapon !== 'wood';
    const sheetKey = isUpgradedArmor || isSteelWeapon ? 'v2_char_warrior_armored' : 'v2_char_warrior_starter';
    return this.hasTexture(sheetKey) ? sheetKey : null;
  }

  public getChar4x4Frame(
    sheetKey: string,
    dir: number,
    isMoving: boolean,
    walkPhase = 0
  ): CharFrameSpec {
    const safeDir = ((dir % 8) + 8) % 8;
    const useArmored = sheetKey === 'v2_char_warrior_armored';
    const idleSpec = (useArmored ? ARMORED_IDLE_BY_DIR : STARTER_IDLE_BY_DIR)[safeDir];
    if (!isMoving) return idleSpec;
    // Alternate walk stride frame with contact frame smoothly on movement phase
    const stride = Math.floor(walkPhase * 1.4) % 2 === 0;
    return stride
      ? (useArmored ? ARMORED_WALK_BY_DIR : STARTER_WALK_BY_DIR)[safeDir]
      : idleSpec;
  }

  public getOrcEliteFrameIndex(dir: number, pose: 'idle' | 'idle1' | 'move' | 'attack' | 'hit' | 'dead', animPhase = 0): number {
    const safeDir = ((dir % 8) + 8) % 8;
    const row = ORC_ELITE_ROW_FOR_DIR[safeDir] ?? 4;
    let col = 0;
    if (pose === 'idle') col = 0;
    else if (pose === 'idle1') col = 1;
    else if (pose === 'move') col = Math.abs(Math.floor(animPhase)) % 8;
    else if (pose === 'attack') col = 4 + (Math.abs(Math.floor(animPhase)) % 3);
    else if (pose === 'hit') col = 2;
    else if (pose === 'dead') col = 7;
    return row * 8 + col;
  }
}
