import { OSAKA_LINES } from './osaka-zones';
import { ALL_PASSES } from './index';
import { CORRIDOR_BY_ID, STATION_BY_ID } from './map-topology';
import type { PassItem } from '../types/pass';

export interface PassMapCoverage {
  /** 全包可用走廊（实线高亮） */
  included: string[];
  /** 基本车费已含，乘特急/指定席需另补特急券（虚线高亮） */
  surcharge?: string[];
  /** 需另购专用追加券（点划线高亮，如全国 JR Pass 搭 Nozomi/Mizuho） */
  specialSurcharge?: string[];
  /** 重点避坑排除段（可开关的红虚线警告，如东海道新干线京都—新大阪） */
  excludedWarning?: string[];
  /** 避坑排除段说明文案（悬停提示用） */
  excludedNote?: string;
}

/**
 * 通票地图覆盖映射（与 ALL_PASSES 100% 一一对应）
 */
export const PASS_MAP_COVERAGE: Record<string, PassMapCoverage> = {
  'nagoya-subway-24h': { included: ['subway-nagoya'] },
  'linimo-day': { included: ['private-linimo'] },
  'wakayama-kishigawa-day': { included: ['private-kishi-wakayama'] },
  'okinawa-shuttle-two': { included: ['bus-okinawa-airport-shuttle'] },
  'sapporo-subway-day': { included: ['subway-sapporo'] },
  'fukuoka-subway-day': { included: ['subway-fukuoka'] },
  // ==================== 全国 & 跨社 JR（5 款） ====================
  'jr-pass-national': {
    included: [
      'shink-hokkaido',
      'shink-tohoku-south',
      'shink-tohoku-mid',
      'shink-tohoku-north',
      'shink-yamagata',
      'jr-ou-yamagata',
      'shink-akita',
      'shink-joetsu-south',
      'shink-joetsu-north',
      'shink-hokuriku-east',
      'shink-hokuriku-mid',
      'shink-hokuriku-west',
      'shink-nishikyushu',
      'jr-hokkaido-south',
      'jr-hokkaido-niseko',
      'jr-hokkaido-furano',
      'jr-hokkaido-north',
      'jr-hokkaido-east',
      'jr-hokkaido-shiretoko',
      'jr-tohoku-matsushima',
      'jr-tohoku-senzan',
      'jr-tohoku-naruko',
      'jr-tohoku-local-iwate',
      'jr-tohoku-geibikei',
      'jr-tohoku-miyako',
      'jr-tohoku-aizu',
      'rail-aizu-scenic',
      'jr-tohoku-hirosaki',
      'jr-tohoku-akita-local',
      'jr-tohoku-uetsu',
      'jr-joban-tohoku',
      'jr-ominato',
      'jr-yamanote',
      'jr-yamanote-detail',
      'jr-chuo-sobu-inner',
      'jr-chuo-sobu-detail',
      'jr-keihin-tohoku-north',
      'jr-utsunomiya-kuroiso',
      'jr-ryomo-ashikaga',
      'jr-agatsuma-joetsu',
      'jr-nex',
      'jr-keiyo-maihama',
      'jr-chiba-choshi',
      'jr-chiba-boso',
      'jr-nex-yokohama',
      'jr-yokohama-shink-link',
      'jr-tokyo-monorail',
      'jr-chuo-kanto',
      'jr-ome-okutama',
      'jr-koumi-kiyosato',
      'jr-chuo-matsumoto',
      'jr-hakuba-oito',
      'jr-tokaido-kanto',
      'jr-yokosuka-kamakura',
      'jr-joban',
      'jr-nikko',
      'jr-nanao-wakura',
      'jr-himi-amaharashi',
      'jr-obama-line',
      'jrc-takayama',
      'jrw-takayama-north',
      'jrc-chuo-west',
      'jre-shinonoi-oito',
      'jrc-ise-kumano',
      'jrw-kinokuni-west',
      'jrc-tokaido-shizuoka',
      'jr-minobu-fuji',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-thunderbird',
      'jrw-haruka',
      'jrw-wakayama-shirahama',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-sanin',
      'jrw-hakubi',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
      'jrs-shikoku-full',
      'jrs-shikoku-north',
      'ferry-shodoshima-shikoku',
      'jrk-fukuoka-wide',
      'jrk-northern',
      'jrk-hohi-aso',
      'jrk-southern',
    ],
    specialSurcharge: [
      'shink-tokaido-kanto',
      'shink-tokaido-chubu',
      'shink-tokaido-kyoto-osaka',
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'shink-kyushu-north',
      'shink-kyushu-south',
    ],
    surcharge: ['jr-aoimori'],
    excludedWarning: ['metro-tokyo-core', ...OSAKA_LINES],
    excludedNote: '全国版 JR Pass 不含任何城市地铁与私铁；东海道/山阳/九州新干线搭 Nozomi/Mizuho 需另购专用追加券（Hikari/Sakura 等全包）',
  },
  'hokuriku-arch-pass': {
    included: [
      'jr-yamanote',
      'jr-yamanote-detail',
      'jr-chuo-sobu-inner',
      'jr-chuo-sobu-detail',
      'jr-keihin-tohoku-north',
      'jr-nex',
      'jr-keiyo-maihama',
      'jr-yokohama-shink-link',
      'jr-tokyo-monorail',
      'shink-tohoku-south',
      'shink-joetsu-south',
      'shink-hokuriku-east',
      'shink-hokuriku-mid',
      'shink-hokuriku-west',
      'jr-nanao-wakura',
      'jr-himi-amaharashi',
      'jrw-thunderbird',
      'jrw-haruka',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
    ],
    excludedWarning: [
      'shink-tokaido-kanto',
      'shink-tokaido-chubu',
      'shink-tokaido-kyoto-osaka',
    ],
    excludedNote: '北陆拱形不可乘坐东海道新干线（东京直达名古屋/京都/大阪段禁用），须经轻井泽—金泽—敦贺绕行',
  },
  'jr-east-south-hokkaido': {
    included: [
      'jr-yamanote',
      'jr-yamanote-detail',
      'jr-chuo-sobu-inner',
      'jr-chuo-sobu-detail',
      'jr-keihin-tohoku-north',
      'jr-utsunomiya-kuroiso',
      'jr-ryomo-ashikaga',
      'jr-agatsuma-joetsu',
      'jr-nex',
      'jr-keiyo-maihama',
      'jr-chiba-choshi',
      'jr-chiba-boso',
      'jr-nex-yokohama',
      'jr-yokohama-shink-link',
      'jr-tokyo-monorail',
      'jr-tokaido-kanto',
      'jr-yokosuka-kamakura',
      'private-izukyu',
      'jr-chuo-kanto',
      'jr-ome-okutama',
      'jr-koumi-kiyosato',
      'jr-chuo-matsumoto',
      'jr-hakuba-oito',
      'jr-joban',
      'jr-joban-tohoku',
      'jr-nikko-through',
      'tobu-nikko-through',
      'jr-nikko',
      'shink-tohoku-south',
      'shink-tohoku-mid',
      'shink-tohoku-north',
      'shink-yamagata',
      'jr-ou-yamagata',
      'shink-akita',
      'shink-joetsu-south',
      'shink-joetsu-north',
      'shink-hokuriku-east',
      'shink-hokuriku-mid',
      'jr-sendai-airport',
      'jr-tohoku-matsushima',
      'jr-tohoku-senzan',
      'jr-tohoku-naruko',
      'jr-tohoku-local-iwate',
      'jr-tohoku-geibikei',
      'jr-tohoku-miyako',
      'jr-tohoku-aizu',
      'rail-aizu-scenic',
      'jr-tohoku-hirosaki',
      'jr-tohoku-akita-local',
      'jr-tohoku-uetsu',
      'jr-aoimori',
      'jr-ominato',
      'shink-hokkaido',
      'jr-hokkaido-south',
      'jr-hokkaido-niseko',
    ],
    excludedWarning: ['shink-tokaido-kanto', 'jr-hokkaido-furano'],
    excludedNote: '不含东海道新干线及道北/道东（旭川/富良野/钏路）',
  },
  'jr-tohoku-south-hokkaido': {
    included: [
      'shink-tohoku-mid',
      'shink-tohoku-north',
      'shink-yamagata',
      'jr-ou-yamagata',
      'shink-akita',
      'jr-sendai-airport',
      'jr-tohoku-matsushima',
      'jr-tohoku-senzan',
      'jr-tohoku-naruko',
      'jr-tohoku-local-iwate',
      'jr-tohoku-geibikei',
      'jr-tohoku-miyako',
      'jr-tohoku-aizu',
      'rail-aizu-scenic',
      'jr-tohoku-hirosaki',
      'jr-tohoku-akita-local',
      'jr-joban-tohoku',
      'jr-aoimori',
      'jr-ominato',
      'shink-hokkaido',
      'jr-hokkaido-south',
      'jr-hokkaido-niseko',
    ],
    excludedWarning: ['shink-tohoku-south'],
    excludedNote: '不含新白河以南的东京首都圈区间',
  },
  'sanyo-sanin-northern-kyushu': {
    included: [
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-chizu',
      'jrw-sanin',
      'jrw-hakubi',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'shink-kyushu-north',
      'shink-nishikyushu',
      'jrk-fukuoka-wide',
      'jrk-northern',
      'jrk-hohi-aso',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'shink-kyushu-south'],
    excludedNote: '不含京都—新大阪东海道新干线，亦不含熊本以南的南九州（鹿儿岛/宫崎）',
  },

  // ==================== JR 东日本（4 款） ====================
  'jr-east-pass-unified': {
    included: [
      'jr-yamanote',
      'jr-yamanote-detail',
      'jr-chuo-sobu-inner',
      'jr-chuo-sobu-detail',
      'jr-keihin-tohoku-north',
      'jr-utsunomiya-kuroiso',
      'jr-ryomo-ashikaga',
      'jr-agatsuma-joetsu',
      'jr-nex',
      'jr-keiyo-maihama',
      'jr-chiba-choshi',
      'jr-chiba-boso',
      'jr-nex-yokohama',
      'jr-yokohama-shink-link',
      'jr-tokyo-monorail',
      'jr-tokaido-kanto',
      'jr-yokosuka-kamakura',
      'private-izukyu',
      'jr-chuo-kanto',
      'jr-ome-okutama',
      'jr-koumi-kiyosato',
      'jr-chuo-matsumoto',
      'jr-hakuba-oito',
      'jr-joban',
      'jr-joban-tohoku',
      'jr-nikko-through',
      'tobu-nikko-through',
      'jr-nikko',
      'shink-tohoku-south',
      'shink-tohoku-mid',
      'shink-tohoku-north',
      'shink-yamagata',
      'jr-ou-yamagata',
      'shink-akita',
      'shink-joetsu-south',
      'shink-joetsu-north',
      'shink-hokuriku-east',
      'shink-hokuriku-mid',
      'jr-sendai-airport',
      'jr-tohoku-matsushima',
      'jr-tohoku-senzan',
      'jr-tohoku-naruko',
      'jr-tohoku-local-iwate',
      'jr-tohoku-geibikei',
      'jr-tohoku-miyako',
      'jr-tohoku-aizu',
      'rail-aizu-scenic',
      'jr-tohoku-hirosaki',
      'jr-tohoku-akita-local',
      'jr-tohoku-uetsu',
      'jr-aoimori',
      'jr-ominato',
    ],
    excludedWarning: ['shink-tokaido-kanto', 'shink-hokkaido'],
    excludedNote: '不含东海道新干线与北海道新干线',
  },
  'jr-tokyo-wide-pass': {
    included: [
      'jr-yamanote',
      'jr-yamanote-detail',
      'jr-chuo-sobu-inner',
      'jr-chuo-sobu-detail',
      'jr-keihin-tohoku-north',
      'jr-utsunomiya-kuroiso',
      'jr-ryomo-ashikaga',
      'jr-agatsuma-joetsu',
      'private-joshin',
      'jr-nex',
      'jr-keiyo-maihama',
      'jr-chiba-choshi',
      'jr-chiba-boso',
      'jr-nex-yokohama',
      'jr-yokohama-shink-link',
      'jr-tokyo-monorail',
      'private-rinkai',
      'shink-tohoku-south',
      'shink-joetsu-south',
      'shink-hokuriku-east',
      'jr-tokaido-kanto',
      'jr-yokosuka-kamakura',
      'private-izukyu',
      'jr-chuo-kanto',
      'jr-ome-okutama',
      'jr-koumi-kiyosato',
      'private-fujikyu',
      'jr-joban',
      'jr-nikko-through',
      'tobu-nikko-through',
      'jr-nikko',
      'private-tobu-kinugawa',
    ],
    excludedWarning: ['shink-tokaido-kanto', 'metro-tokyo-core'],
    excludedNote: '严禁乘坐东海道新干线（东京—热海段属 JR 东海）；不含东京 Metro/都营地铁',
  },
  'jr-nex-round-trip': {
    included: ['jr-nex', 'jr-nex-yokohama', 'jr-yamanote'],
    excludedWarning: ['private-keisei-skyliner'],
    excludedNote: '仅限 JR 成田特快 N\'EX 往返与指定 JR 站不出站换乘，不可坐京成 Skyliner',
  },
  'jr-tokunai-pass': {
    included: ['jr-yamanote', 'jr-chuo-sobu-inner'],
    excludedWarning: ['metro-tokyo-core', 'jr-nex'],
    excludedNote: '仅限东京都 23 区内 JR 普通/快速，不含地铁与成田机场',
  },

  // ==================== JR 东海（4 款） ====================
  'jrc-takayama-hokuriku': {
    included: [
      'jrc-takayama',
      'jrw-takayama-north',
      'bus-shirakawago',
      'bus-hokutetsu-shirakawago',
      'bus-toyama-shirakawago',
      'bus-kaetsuno-world-heritage',
      'bus-takaoka-shirakawago',
      'shink-hokuriku-core',
      'jrw-thunderbird',
      'jrw-haruka',
    ],
    excludedWarning: ['shink-tokaido-chubu', 'shink-tokaido-kyoto-osaka'],
    excludedNote: '不含东海道新干线（名古屋不能直坐新干线往京都/大阪，须走高山—白川乡—金泽—敦贺环线）',
  },
  'jrc-alpine-takayama-matsumoto': {
    included: ['jrc-takayama', 'jrw-takayama-north', 'jrc-chuo-west', 'jre-shinonoi-oito', 'ropeway-alpine'],
    excludedWarning: ['bus-shirakawago', 'shink-tokaido-chubu'],
    excludedNote: '不含白川乡巴士与任何新干线，专注名古屋—高山—富山—立山黑部—松本环线',
  },
  'jrc-ise-kumano-wakayama': {
    included: ['jrc-ise-kumano', 'jrw-kinokuni-west', 'jrw-wakayama-shirahama', 'private-kishi-wakayama', 'jrw-kansai-core', 'jrw-yumesaki-usj'],
    excludedWarning: ['shink-tokaido-chubu', 'private-kintetsu-nagoya-ise'],
    excludedNote: '不含近铁电车与东海道新干线，走 JR 环纪伊半岛线路',
  },
  'jrc-mt-fuji-shizuoka-mini': {
    included: ['jrc-tokaido-shizuoka', 'jr-minobu-fuji', 'jrc-gotemba-line', 'bus-fujikyu-gotemba', 'private-izuhakone'],
    excludedWarning: ['shink-tokaido-chubu', 'shink-tokaido-kanto'],
    excludedNote: '仅限 JR 普通/快速列车，不含东海道新干线与东京—热海段',
  },

  // ==================== JR 北海道（3 款） ====================
  'jr-hokkaido-rail-pass': {
    included: [
      'jr-hokkaido-south',
      'jr-hokkaido-niseko',
      'jr-hokkaido-furano',
      'jr-hokkaido-north',
      'jr-hokkaido-east',
      'jr-hokkaido-shiretoko',
    ],
    excludedWarning: ['shink-hokkaido'],
    excludedNote: '全系 JR 北海道通票均不含北海道新干线',
  },
  'jr-hokkaido-sapporo-noboribetsu': {
    included: ['jr-hokkaido-noboribetsu'],
    excludedWarning: ['jr-hokkaido-furano'],
    excludedNote: '仅覆盖新千岁—札幌—小樽—登别，不可往洞爷/函馆或旭川/富良野',
  },
  'jr-hokkaido-sapporo-furano': {
    included: ['jr-hokkaido-furano'],
    excludedWarning: ['jr-hokkaido-noboribetsu'],
    excludedNote: '仅覆盖新千岁—札幌—小樽—旭川—美瑛—富良野，不含登别/函馆',
  },

  // ==================== JR 西日本（12 款） ====================
  'jrw-kansai-mini': {
    included: ['jrw-kansai-core', 'jrw-yumesaki-usj', 'jrw-kobe-mini'],
    surcharge: ['jrw-haruka'],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'shink-sanyo-east'],
    excludedNote: '仅限指定区域普通及快速列车，HARUKA 需另购特急券。',
  },
  'jrw-west-qr-kansai-area': {
    included: ['jrw-kansai-core', 'jrw-kobe-himeji', 'jrw-biwako', 'jrw-yumesaki-usj', 'jrw-sagano', 'jrw-haruka', 'jrw-thunderbird'],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'shink-sanyo-east'],
    excludedNote: '不含任何新干线（仅含 JR 普通/快速/新快速及关空特急 Haruka）',
  },
  'jrw-kansai-wide': {
    included: [
      'shink-sanyo-east',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-thunderbird',
      'jr-obama-line',
      'jrw-wakayama-shirahama',
      'private-kishi-wakayama',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-chizu',
      'jrw-okayama-kurashiki',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka'],
    excludedNote: '严禁乘坐京都—新大阪间东海道新干线（请改乘 JR 新快速或 Haruka）',
  },
  'jrw-kansai-hiroshima': {
    included: [
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-chizu',
      'jrw-wakayama-shirahama',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'shink-sanyo-west'],
    excludedNote: '不含京都—新大阪东海道新干线，不含广岛以西至博多段',
  },
  'jrw-kansai-hokuriku': {
    included: [
      'shink-sanyo-east',
      'shink-hokuriku-west',
      'jr-nanao-wakura',
      'jr-himi-amaharashi',
      'jr-obama-line',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-thunderbird',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-wakayama-shirahama',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'bus-shirakawago'],
    excludedNote: '不含京都—新大阪东海道新干线，不含白川乡浓飞巴士',
  },
  'jrw-kansai-sanin': {
    included: [
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-chizu',
      'jrw-sanin',
      'jrw-hakubi',
    ],
    excludedWarning: ['shink-sanyo-east', 'shink-tokaido-kyoto-osaka'],
    excludedNote: '不含山阳新干线与东海道新干线（全程乘坐 JR 在来线特急）',
  },
  'jrw-sanyo-sanin': {
    included: [
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-chizu',
      'jrw-sanin',
      'jrw-hakubi',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka', 'shink-kyushu-north'],
    excludedNote: '不含京都—新大阪东海道新干线，不含博多以外九州线路',
  },
  'jrw-setouchi': {
    included: [
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'ferry-setouchi',
      'ferry-hiroshima-matsuyama',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
      'jrs-shikoku-north',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka'],
    excludedNote: '不含京都—新大阪东海道新干线，四国仅含高松—松山北线',
  },
  'jrw-all-area': {
    included: [
      'shink-hokuriku-west',
      'jr-nanao-wakura',
      'jr-himi-amaharashi',
      'jr-obama-line',
      'shink-sanyo-east',
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'jrw-kansai-core',
      'jr-osaka-loop-detail',
      'jrw-kobe-himeji',
      'jrw-biwako',
      'jrw-yumesaki-usj',
      'jrw-sagano',
      'jrw-haruka',
      'jrw-thunderbird',
      'jrw-wakayama-shirahama',
      'private-kishi-wakayama',
      'jrw-kinosaki-tango',
      'jrw-bantan',
      'private-tango-rail',
      'jrw-chizu',
      'jrw-sanin',
      'jrw-hakubi',
      'jrw-sanyo-local',
      'ferry-miyajima',
      'jr-seto-ohashi',
      'jrs-seto-ohashi-south',
    ],
    excludedWarning: ['shink-tokaido-kyoto-osaka'],
    excludedNote: '覆盖 JR 西日本全管区，仅不含京都—新大阪间东海道新干线',
  },
  'jrw-hokuriku-area': {
    included: ['shink-hokuriku-core', 'jr-nanao-wakura', 'jr-himi-amaharashi'],
    excludedWarning: ['jrw-thunderbird'],
    excludedNote: '仅覆盖敦贺—福井—金泽—富山—黑部宇奈月，不含大阪/京都往敦贺段',
  },
  'jrw-hiroshima-yamaguchi': {
    included: ['shink-sanyo-west', 'jrw-sanyo-local', 'ferry-miyajima'],
    excludedWarning: ['shink-sanyo-east'],
    excludedNote: '覆盖三原/广岛至博多，不含冈山与关西',
  },
  'jrw-okayama-hiroshima-yamaguchi': {
    included: [
      'shink-sanyo-mid',
      'shink-sanyo-west',
      'jrw-sanyo-local',
      'ferry-miyajima',
    ],
    excludedWarning: ['shink-sanyo-east'],
    excludedNote: '覆盖冈山/仓敷—尾道—广岛—山口—博多，不含关西',
  },
  'jrw-haruka-one-way': {
    included: ['jrw-haruka'],
    excludedWarning: ['shink-tokaido-kyoto-osaka'],
    excludedNote: '仅限关西机场往返大阪/京都/神户/奈良单程 1 次',
  },

  // ==================== JR 四国（1 款） ====================
  'jr-all-shikoku': {
    included: ['tram-iyo-dogo', 'iyo-takahama', 'jrs-shikoku-full', 'jrs-shikoku-north', 'jrs-seto-ohashi-south', 'ferry-shodoshima-shikoku'],
    excludedWarning: ['jr-seto-ohashi'],
    excludedNote: '不含本州侧儿岛—冈山段（仅儿岛以南可用）',
  },

  // ==================== JR 九州（4 款） ====================
  'jr-kyushu-all': {
    included: [
      'shink-kyushu-north',
      'shink-kyushu-south',
      'shink-nishikyushu',
      'jrk-fukuoka-wide',
      'jrk-northern',
      'jrk-hohi-aso',
      'jrk-southern',
    ],
    excludedWarning: ['shink-sanyo-west'],
    excludedNote: '严禁乘坐博多—小仓间山阳新干线（属 JR 西日本，请改乘 JR 九州特急音速号 Sonic）',
  },
  'jr-kyushu-northern': {
    included: [
      'shink-kyushu-north',
      'shink-nishikyushu',
      'jrk-fukuoka-wide',
      'jrk-northern',
      'jrk-hohi-aso',
    ],
    excludedWarning: ['shink-sanyo-west', 'shink-kyushu-south'],
    excludedNote: '严禁乘坐博多—小仓山阳新干线；不含熊本以南（鹿儿岛/宫崎）',
  },
  'jr-kyushu-southern': {
    included: ['shink-kyushu-south', 'jrk-southern'],
    excludedWarning: ['shink-kyushu-north'],
    excludedNote: '仅含熊本·大分一线以南，不含博多/福冈/由布院/长崎',
  },
  'jr-kyushu-fukuoka-wide': {
    included: ['jrk-fukuoka-wide'],
    excludedWarning: ['shink-sanyo-west', 'shink-kyushu-north'],
    excludedNote: '仅限普通/快速自由席，不含新干线与特急',
  },

  // ==================== 关东非 JR 通票（25 款） ====================
  'greater-tokyo-pass': {
    included: [
      'metro-tokyo-core',
      'metro-toei-core',
      'metro-tokyo-detail', 'metro-marunouchi-west', 'metro-hibiya', 'metro-ginza-east', 'metro-hanzomon',
      'toei-tokyo-detail',
      'private-tokyu-detail',
      'private-keio-detail',
      'private-seibu-detail',
      'private-keikyu-detail',
      'private-yurikamome',
      'private-keisei-skyliner',
      'private-keisei-local',
      'private-keikyu-haneda',
      'private-keikyu-misaki',
      'private-tokyu-triangle',
      'private-tokyu-toyoko',
      'private-minatomirai',
      'private-keio-takao',
      'private-keio-inokashira',
      'private-tobu-kawagoe',
      'private-seibu-kawagoe',
    ],
    surcharge: [
      'private-odakyu-odawara',
      'private-odakyu-enoshima',
      'private-tobu-nikko',
      'private-tobu-kinugawa',
      'private-seibu-chichibu',
    ],
    excludedWarning: ['jr-yamanote', 'jr-tokyo-monorail', 'private-enoden'],
    excludedNote: '不含任何 JR 线路、东京单轨、临海线与江之电；私铁收费特急（浪漫特快/SPACIA/Skyliner/Laview）需另购特急券',
  },
  'tokyo-subway-ticket': {
    included: ['metro-tokyo-core', 'metro-tokyo-detail', 'metro-marunouchi-west', 'metro-hibiya', 'metro-ginza-east', 'metro-hanzomon', 'metro-toei-core', 'toei-tokyo-detail'],
    excludedWarning: ['jr-yamanote', 'private-yurikamome'],
    excludedNote: '仅限东京 Metro 9 线 + 都营地铁 4 线，不含 JR 山手线、台场百合海鸥号及直通私铁越界段',
  },
  'tokyo-metro-24h': {
    included: ['metro-tokyo-core', 'metro-tokyo-detail', 'metro-marunouchi-west', 'metro-hibiya', 'metro-ginza-east', 'metro-hanzomon'],
    excludedWarning: ['metro-toei-core', 'jr-yamanote'],
    excludedNote: '仅限东京 Metro 9 线，不含都营地铁 4 线与 JR',
  },
  'toei-one-day-pass': {
    included: ['metro-toei-core', 'toei-tokyo-detail'],
    excludedWarning: ['metro-tokyo-core', 'jr-yamanote'],
    excludedNote: '含都营地铁 4 线 + 都营巴士 + 荒川线 + 日暮里舍人线，不含东京 Metro 9 线',
  },
  'yurikamome-1day': {
    included: ['private-yurikamome'],
    excludedWarning: ['private-rinkai'],
    excludedNote: '仅限百合海鸥号全线，不含临海线',
  },
  'rinkai-line-1day': {
    included: ['private-rinkai'],
    excludedWarning: ['private-yurikamome'],
    excludedNote: '仅限临海线（大崎—新木场），不含百合海鸥号',
  },
  'keisei-skyliner-subway': {
    included: ['private-keisei-skyliner', 'metro-tokyo-core', 'metro-tokyo-detail', 'metro-marunouchi-west', 'metro-hibiya', 'metro-ginza-east', 'metro-hanzomon', 'metro-toei-core', 'toei-tokyo-detail'],
    excludedWarning: ['jr-nex', 'jr-yamanote'],
    excludedNote: '含京成 Skyliner 指定席 + 东京双地铁 13 线，不含 JR 线路',
  },
  'keikyu-haneda-subway': {
    included: ['private-keikyu-haneda', 'metro-tokyo-core', 'metro-tokyo-detail', 'metro-marunouchi-west', 'metro-hibiya', 'metro-ginza-east', 'metro-hanzomon', 'metro-toei-core', 'toei-tokyo-detail'],
    excludedWarning: ['jr-tokyo-monorail', 'jr-yamanote'],
    excludedNote: '含京急羽田机场线 + 东京双地铁 13 线，不含东京单轨与 JR',
  },
  'odakyu-hakone-freepass': {
    included: ['private-hakone-loop'],
    surcharge: ['private-odakyu-odawara'],
    excludedWarning: ['shink-tokaido-kanto'],
    excludedNote: '箱根 8 大交通全包；新宿↔小田原搭浪漫特快需另购特急券（普通/急行免费）',
  },
  'odakyu-hakone-kamakura': {
    included: ['private-hakone-loop', 'private-enoden'],
    surcharge: ['private-odakyu-odawara', 'private-odakyu-enoshima'],
    excludedWarning: ['jr-yokosuka-kamakura'],
    excludedNote: '小田急全线 + 箱根 8 大交通 + 江之电全线；搭浪漫特快需另购特急券',
  },
  'odakyu-fuji-hakone': {
    included: ['private-hakone-loop', 'bus-hakone-fuji', 'bus-fujikyu-gotemba', 'private-fujikyu'],
    surcharge: ['private-odakyu-odawara'],
    excludedWarning: ['jr-chuo-kanto'],
    excludedNote: '箱根 + 河口湖/富士五湖全覆盖；搭浪漫特快或富士急特急需另购特急券',
  },
  'odakyu-enoshima-kamakura': {
    included: ['private-enoden'],
    surcharge: ['private-odakyu-enoshima', 'private-odakyu-odawara'],
    excludedWarning: ['jr-yokosuka-kamakura'],
    excludedNote: '含小田急往返藤泽 + 江之电全线；搭浪漫特快需另购特急券，不含 JR',
  },
  'enoden-noriorikun': {
    included: ['private-enoden'],
    excludedWarning: ['jr-yokosuka-kamakura'],
    excludedNote: '仅限江之岛电铁全线（藤泽—江之岛—镰仓）',
  },
  'fujikyu-mt-fuji-pass': {
    included: ['private-fujikyu', 'bus-fujikyu-gotemba'],
    excludedWarning: ['jr-chuo-kanto'],
    excludedNote: '含富士急行线与富士五湖巴士，不含新宿—大月段 JR 车费',
  },
  'tobu-nikko-world-heritage': {
    included: ['private-tobu-kinugawa', 'bus-tobu-nikko-heritage'],
    surcharge: ['private-tobu-nikko'],
    excludedWarning: ['bus-tobu-okunikko', 'jr-nikko'],
    excludedNote: '含东武日光世界遗产巡回巴士（至东照宫/神桥），不含中禅寺湖/奥日光巴士；搭东武特急 SPACIA / SPACIA X 需另购特急券',
  },
  'tobu-nikko-all-area': {
    included: ['private-tobu-kinugawa', 'private-yagan-yunishigawa', 'bus-tobu-nikko-heritage', 'bus-tobu-okunikko'],
    surcharge: ['private-tobu-nikko'],
    excludedWarning: ['jr-nikko'],
    excludedNote: '含日光全域东武巴士、中禅寺湖游船与明智平缆车；搭东武特急需另购特急券',
  },
  'tobu-kawagoe-discount': {
    included: ['private-tobu-kawagoe'],
    excludedWarning: ['private-seibu-kawagoe'],
    excludedNote: '仅限池袋出发的东武东上线往返（高级版加含川越巴士）',
  },
  'seibu-1day-pass': {
    included: ['private-seibu-kawagoe', 'private-seibu-detail'],
    surcharge: ['private-seibu-chichibu'],
    excludedWarning: ['private-chichibu-nagatoro'],
    excludedNote: '覆盖西武全线（不含秩父铁道长瀞段）；搭西武特急 Laview 需另购特急券',
  },
  'seibu-1day-nagatoro': {
    included: ['private-seibu-kawagoe', 'private-chichibu-nagatoro'],
    surcharge: ['private-seibu-chichibu'],
    excludedWarning: ['private-tobu-kawagoe'],
    excludedNote: '覆盖西武全线 + 秩父铁道长瀞段；搭西武特急 Laview 需另购特急券',
  },
  'seibu-kawagoe-pass': {
    included: ['private-seibu-kawagoe'],
    excludedWarning: ['private-tobu-kawagoe'],
    excludedNote: '仅限西武新宿/高田马场/池袋往返本川越 1 次',
  },
  'tokyu-1day-pass': {
    included: ['private-tokyu-triangle', 'private-tokyu-toyoko', 'private-tokyu-detail'],
    excludedWarning: ['private-minatomirai'],
    excludedNote: '覆盖东急全线（至横滨），不含横滨港未来线',
  },
  'tokyu-triangle-pass': {
    included: ['private-tokyu-triangle'],
    excludedWarning: ['private-tokyu-toyoko'],
    excludedNote: '仅限涩谷—自由之丘—二子玉川三角核心区',
  },
  'tokyu-minatomirai-pass': {
    included: ['private-tokyu-toyoko', 'private-minatomirai'],
    excludedWarning: ['jr-tokaido-kanto'],
    excludedNote: '含东急线往返横滨 + 港未来线无限乘',
  },
  'keio-mt-takao-ticket': {
    included: ['private-keio-takao'],
    excludedWarning: ['jr-chuo-kanto'],
    excludedNote: '含京王线往返高尾山口 + 高尾山缆车/吊椅',
  },
  'keikyu-misaki-maguro': {
    included: ['private-keikyu-misaki'],
    excludedWarning: ['jr-yokosuka-kamakura'],
    excludedNote: '含京急往返三崎口 + 当地巴士 + 鲔鱼餐券',
  },

  // ==================== 关西 / 中部 / 广岛 / 九州 / 冲绳非 JR（19 款） ====================
  'kansai-railway-pass-lite': {
    included: [
      ...OSAKA_LINES,
      'private-osaka-monorail',
      'private-hankyu',
      'private-hankyu-takarazuka',
      'private-hankyu-randen-detail',
      'private-hanshin',
      'private-keihan',
      'private-keihan-eizan-detail',
      'private-eizan-detail',
      'private-eizan-kibune',
    ],
    surcharge: [
      'private-kintetsu-kansai',
      'private-kintetsu-nara-detail',
      'private-nankai-airport',
      'private-nankai-detail',
      'private-nankai-koyasan',
    ],
    excludedWarning: ['jrw-kansai-core', 'metro-kyoto'],
    excludedNote: '不含任何 JR 线路与京都市营地铁；搭近铁/南海收费特急需另购特急券',
  },
  'kintetsu-rail-pass': {
    included: [],
    surcharge: ['private-kintetsu-kansai', 'private-kintetsu-nara-detail', 'private-kintetsu-nagoya-ise'],
    excludedWarning: ['jrw-kansai-core', 'jrw-haruka'],
    excludedNote: '普通/急行全免费，搭乘近铁特急（火之鸟/志摩之风等）需另购特急券；1/2日仅含大阪—奈良—京都区，5日含名古屋与伊势志摩',
  },
  'keihan-sightseeing-pass': {
    included: ['private-keihan', 'private-keihan-eizan-detail'],
    excludedWarning: ['jrw-kansai-core', 'private-hankyu'],
    excludedNote: '仅限京阪本线/宇治线，不含 JR 与大阪地铁',
  },
  'hankyu-tourist-pass': {
    included: ['private-hankyu', 'private-hankyu-takarazuka', 'private-hankyu-randen-detail'],
    excludedWarning: ['jrw-kansai-core', 'private-keihan'],
    excludedNote: '覆盖阪急全线（梅田—京都河原町/岚山/神户三宫/宝冢/箕面）',
  },
  'hankyu-hanshin-1day': {
    included: ['private-hankyu', 'private-hankyu-takarazuka', 'private-hanshin'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '覆盖阪急 + 阪神全线，不含 JR 与大阪地铁',
  },
  'nankai-all-line-2day': {
    included: ['private-nankai-detail'],
    surcharge: ['private-nankai-airport', 'private-nankai-koyasan'],
    excludedWarning: ['jrw-haruka', ...OSAKA_LINES],
    excludedNote: '南海全线普通/急行免费，搭特急 Rapi:t / Koya 需另购特急券',
  },
  'nankai-koyasan-pass': {
    included: ['private-nankai-koyasan'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '含难波↔高野山往返、缆车与高野山林间巴士',
  },
  'nankai-rapit-ticket': {
    included: ['private-nankai-airport'],
    excludedWarning: ['jrw-haruka'],
    excludedNote: '关西机场直达大阪难波全车指定席单程',
  },
  'arima-rokko-pass': {
    included: ['private-arima-rokko', 'private-hankyu', 'private-hankyu-takarazuka', 'private-hanshin'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '串联神户私铁 + 六甲缆车/空中缆车 + 有马温泉泡汤券',
  },
  'osaka-amazing-pass': {
    included: [...OSAKA_LINES, 'osaka-yumeshima', 'private-hankyu', 'private-hanshin', 'private-keihan'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '含大阪地铁/巴士 + 大阪市内私铁段 + 约 40 景点免费，不含 JR 大阪环状线',
  },
  'osaka-metro-enjoy-eco': {
    included: [...OSAKA_LINES],
    excludedWarning: ['jrw-kansai-core', 'osaka-yumeshima'],
    excludedNote: 'Enjoy Eco 不含梦洲站、JR 及部分指定巴士线路',
  },
  'kyoto-subway-bus-1day': {
    included: ['metro-kyoto', 'subway-kyoto-detail'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '覆盖京都市营地铁 + 市区及岚山指定巴士，不含 JR',
  },
  'kyoto-subway-1day': {
    included: ['metro-kyoto', 'subway-kyoto-detail'],
    excludedWarning: ['jrw-kansai-core'],
    excludedNote: '仅限京都市营地铁乌丸线与东西线，不含巴士',
  },
  'meitetsu-2day-free': {
    included: [],
    surcharge: ['private-meitetsu', 'private-meitetsu-detail'],
    excludedWarning: ['jrc-takayama'],
    excludedNote: '名铁全线普通/快速特急免费，搭 μ-SKY 等特别车厢需加购 μ-ticket',
  },
  'shoryudo-bus-pass': {
    included: ['bus-shoryudo-nagoya', 'bus-shirakawago', 'bus-hokutetsu-shirakawago', 'bus-toyama-shirakawago', 'bus-hirayu-shinhotaka', 'bus-alpico-kamikochi'],
    excludedWarning: ['shink-tokaido-chubu'],
    excludedNote: '纯中部高速巴士通票，覆盖中部机场—名古屋—高山—白川乡—金泽（5日版延至松本/新穗高）',
  },
  'visit-hiroshima-tourist-pass': {
    included: ['ferry-miyajima', 'tram-hiroden', 'tram-hiroshima-port'],
    excludedWarning: ['shink-sanyo-mid'],
    excludedNote: '覆盖广岛路面电车 + 市区巴士 + 宫岛双社渡轮，不含 JR 铁路',
  },
  'kyushu-sunq-pass': {
    included: ['bus-sunq-north', 'bus-sunq-south', 'kyushu-scenic-detail'],
    excludedWarning: ['shink-kyushu-north', 'shink-kyushu-south'],
    excludedNote: '九州全境高速与路线巴士通票（补齐黑川温泉、高千穗峡等无铁路景区），不含 JR',
  },
  'nishitetsu-dazaifu-yanagawa': {
    included: ['private-nishitetsu', 'private-nishitetsu-detail'],
    excludedWarning: ['jrk-fukuoka-wide'],
    excludedNote: '含西铁福冈天神↔太宰府↔柳川往返及柳川游船',
  },
  'okinawa-yui-rail-pass': {
    included: ['monorail-okinawa'],
    excludedWarning: [],
    excludedNote: '覆盖冲绳单轨电车全线 19 站（那霸机场—国际通—首里—日子浦西）',
  },
};

export function getPassCoverage(passId: string): PassMapCoverage {
  return PASS_MAP_COVERAGE[passId] ?? { included: [] };
}

/** 计算单张或多张通票联合的地图地理边界 [[west, south], [east, north]] */
export function getPassesBounds(
  passIds: string[]
): [[number, number], [number, number]] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const id of passIds) {
    const cov = PASS_MAP_COVERAGE[id];
    if (!cov) continue;
    const activeCorridors = [
      ...cov.included,
      ...(cov.surcharge ?? []),
      ...(cov.specialSurcharge ?? []),
    ];
    for (const cid of activeCorridors) {
      const corridor = CORRIDOR_BY_ID[cid];
      if (!corridor) continue;
      for (const sid of corridor.stationIds) {
        const st = STATION_BY_ID[sid];
        if (!st) continue;
        if (st.coords[0] < minLng) minLng = st.coords[0];
        if (st.coords[0] > maxLng) maxLng = st.coords[0];
        if (st.coords[1] < minLat) minLat = st.coords[1];
        if (st.coords[1] > maxLat) maxLat = st.coords[1];
      }
    }
  }

  if (!Number.isFinite(minLng)) return null;

  // Add subtle minimum padding for compact city/single-line passes (e.g. Okinawa / Tokyo Metro)
  const lngPad = Math.max((maxLng - minLng) * 0.14, 0.12);
  const latPad = Math.max((maxLat - minLat) * 0.14, 0.08);
  return [
    [minLng - lngPad, minLat - latPad],
    [maxLng + lngPad, maxLat + latPad],
  ];
}

/** 反查某车站/枢纽被哪些通票覆盖（区分全包 vs 需补特急券/追加券） */
export interface StationPassHit {
  pass: PassItem;
  access: 'included' | 'surcharge' | 'specialSurcharge';
}

const STATION_HITS_CACHE = new Map<string, StationPassHit[]>();

export function getPassesCoveringStation(stationId: string): StationPassHit[] {
  const cached = STATION_HITS_CACHE.get(stationId);
  if (cached) return cached;

  const hits: StationPassHit[] = [];

  for (const pass of ALL_PASSES) {
    const cov = PASS_MAP_COVERAGE[pass.id];
    if (!cov || pass.archived) continue;
    if (pass.id === 'fukuoka-subway-day' && stationId === 'momochihama') continue;
    if (pass.id === 'odakyu-enoshima-kamakura' && ['odawara', 'hakone-yumoto'].includes(stationId)) continue;
    if (pass.variants.some(v => v.airportDestinations)) {
      if (stationId === 'kix' || pass.variants.some(v => v.airportDestinations?.includes(stationId))) {
        hits.push({ pass, access: 'included' });
      }
      continue;
    }

    const hasStationIn = (corridorIds?: string[]) =>
      Boolean(
        corridorIds?.some((cid) =>
          CORRIDOR_BY_ID[cid]?.stationIds.includes(stationId)
        )
      );

    if (hasStationIn(cov.included)) {
      hits.push({ pass, access: 'included' });
    } else if (hasStationIn(cov.surcharge)) {
      hits.push({ pass, access: 'surcharge' });
    } else if (hasStationIn(cov.specialSurcharge)) {
      hits.push({ pass, access: 'specialSurcharge' });
    }
  }

  hits.sort((a, b) => b.pass.popularity - a.pass.popularity);
  STATION_HITS_CACHE.set(stationId, hits);
  return hits;
}
