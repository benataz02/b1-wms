export type DocKind = 'PurchaseOrders' | 'Orders';
export type TargetKind = 'PurchaseDeliveryNotes' | 'DeliveryNotes';
export interface DocLine { LineNum: number; ItemCode: string; ItemDescription: string; RemainingOpenQuantity: number; WarehouseCode: string; LineStatus: string }
export interface Doc { DocEntry: number; DocNum: number; CardCode: string; CardName: string; DocDueDate: string; DocumentLines: DocLine[] }
export interface WhsInfo { WarehouseCode: string; InStock: number; Committed: number; Ordered: number }
export interface ItemStock { ItemCode: string; ItemName: string | null; BarCode: string | null; ItemWarehouseInfoCollection: WhsInfo[] }
export interface Warehouse { WarehouseCode: string; WarehouseName: string }
export interface TargetLine { BaseType: 22 | 17; BaseEntry: number; BaseLine: number; Quantity: number; WarehouseCode: string }
export interface TargetDoc { CardCode: string; DocumentLines: TargetLine[] }
export interface Creds { CompanyDB: string; UserName: string; Password: string }
export interface Api {
  mode: 'demo' | 'live';
  login(c: Creds): Promise<void>;
  companyLabel(): string;
  warehouses(): Promise<Warehouse[]>;
  /** only open lines in whs; docs with none dropped */
  openDocs(kind: DocKind, whs: string): Promise<Doc[]>;
  getItems(codes: string[]): Promise<ItemStock[]>;
  searchItems(q: string): Promise<ItemStock[]>;
  post(kind: TargetKind, body: TargetDoc): Promise<{ DocNum: number }>;
}
export class SlError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}
