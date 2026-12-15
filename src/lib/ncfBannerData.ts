import data from '../../data/banners.json';
import type { Banner, BannerConfig } from './ncfBanner.ts';

export const BANNERS: Banner[] = (data as any).banners;
export const CONFIG: BannerConfig = { site: (data as any).site, close: (data as any).close, copy: (data as any).copy, photos: (data as any).photos };
