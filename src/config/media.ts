export const MEDIA = {
  youtube: {
    label: 'Morning Azkar',
    videoId: 'V2Brp_esIVI',
    url: 'https://www.youtube.com/watch?v=V2Brp_esIVI',
  },
  stations: [
    { label: 'Ain FM', streamUrl: 'https://radio.ainfm.site/ainfm' },
    { label: 'Hala FM', streamUrl: 'https://hala-alrayamedia.radioca.st/;' },
    { label: 'Mazaj FM', streamUrl: 'https://mazajfm.ice.infomaniak.ch/mazajfm-192.mp3' },
  ],
} as const

export type Station = typeof MEDIA.stations[number]
