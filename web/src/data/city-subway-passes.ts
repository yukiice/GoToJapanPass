import type { PassItem } from '../types/pass';

// Ordinary adult and child fares published by the municipal transport bureaus.
export const CITY_SUBWAY_PASSES: PassItem[] = [
  {
    id: 'nagoya-subway-24h', code: 'NG-01', name: '名古屋地铁全线 24 小时券',
    jaName: '地下鉄全線24時間券', enName: 'Nagoya Subway 24-Hour Ticket',
    issuer: '名古屋市交通局', brandColor: '#B45309', regions: ['chubu'], category: 'subway',
    validitySummary: '首次进闸起连续 24 小时', eligibility: 'anyone', ticketFormats: ['车站购票'],
    expressPolicy: 'local_only', popularity: 79,
    variants: [{ label: '地铁全线 24 小时', adultJpy: 760, childJpy: 380, days: 1 }],
    includedLines: ['名古屋市营地铁全线，可在有效期内跨日使用。'],
    keyDestinations: ['名古屋', '名古屋城', '大须观音', '荣', '东山公园', '名古屋港', '藤之丘'],
    surchargeNotes: ['算账按一个旅行日估算。周末、节假日或每月 8 日可另行比较周末环保券。'],
    exclusions: ['不含市巴士、JR、名铁、青波线和 Linimo。'],
    keywords: ['名古屋地铁', '名古屋市营地铁', '名古屋水族馆'],
  },
  {
    id: 'sapporo-subway-day', code: 'SP-01', name: '札幌地铁一日券',
    jaName: '地下鉄専用1日乗車券・ドニチカキップ', enName: 'Sapporo Subway One-Day Ticket',
    issuer: '札幌市交通局', brandColor: '#087769', regions: ['hokkaido'], category: 'subway',
    validitySummary: '1 个运营日', eligibility: 'anyone', ticketFormats: ['车站购票'],
    expressPolicy: 'local_only', popularity: 79,
    variants: [
      { label: '普通 1 日券', adultJpy: 830, childJpy: 420, days: 1 },
      { label: '周末及节假日券', adultJpy: 520, childJpy: 260, days: 1, weekendOnly: true },
    ],
    includedLines: ['札幌市营地铁南北线、东西线、东丰线'],
    keyDestinations: ['札幌', '大通', '薄野', '圆山公园', '宫之泽', '福住'],
    surchargeNotes: ['周末券限周六、周日、日本法定节假日及 12 月 29 日至 1 月 3 日。未指定日期时算账采用普通票价。'],
    exclusions: ['不含新千岁机场至札幌的 JR 列车、市电及巴士'],
    keywords: ['札幌地铁', '周末券', 'Donichika'],
  },
  {
    id: 'fukuoka-subway-day', code: 'FK-01', name: '福冈市地铁一日券',
    jaName: '福岡市地下鉄 1日乗車券', enName: 'Fukuoka City Subway 1 Day Pass',
    issuer: '福冈市交通局', brandColor: '#1262A4', regions: ['kyushu'], category: 'subway',
    validitySummary: '1 个运营日', eligibility: 'anyone', ticketFormats: ['车站购票'],
    expressPolicy: 'local_only', popularity: 81,
    variants: [{ label: '地铁全线 1 日券', adultJpy: 640, childJpy: 320, days: 1 }],
    includedLines: ['福冈市地铁空港线、箱崎线、七隈线'],
    keyDestinations: ['福冈机场', '博多', '天神', '中洲川端', '大濠公园', '药院'],
    surchargeNotes: ['福冈机场站位于国内线航站楼，国际线旅客需先接驳。'],
    exclusions: ['不含 JR 筑肥线、西铁电车和巴士。百道滨需另行步行或接驳。'],
    keywords: ['福冈地铁', '福冈市营地铁', '福冈地下铁'],
  },
];
