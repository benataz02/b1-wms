export type Screen = 'dash' | 'receive' | 'pick' | 'stock';
export interface ScreenProps { whs: string; go: (s: Screen) => void; onError: (e: unknown) => void }
