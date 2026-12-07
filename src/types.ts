export interface Monitor {
  /** Certification tier, e.g. "G-SYNC Compatible". */
  type: string;
  manufacturer: string;
  model: string;
  hdr: boolean;
  /** Size exactly as listed by NVIDIA (may contain several sizes). */
  size: string;
  /** Every numeric size in `size`, in inches. */
  sizes: number[];
  /** Panel type as listed, e.g. "Nano IPS". */
  panel: string;
  /** Normalised panel family used by the filter: IPS, VA, TN, OLED, Mini LED, Other. */
  panelGroup: string;
  /** Resolution exactly as listed, e.g. "2560x1440 (QHD)". */
  resolution: string;
  width: number;
  height: number;
  /** Normalised resolution label used by the filter, e.g. "1440p". */
  resCategory: string;
  /** Variable refresh range as listed, e.g. "48-240Hz". */
  vrr: string;
  vrrMin: number;
  vrrMax: number;
  overdrive: boolean;
  input: string;
  driver: string;
}

export interface Dataset {
  generatedAt: string;
  source: string;
  monitors: Monitor[];
}
