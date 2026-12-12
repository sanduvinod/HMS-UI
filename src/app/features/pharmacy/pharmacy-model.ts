export interface Batch {medicineId?:string;category?:string;id:string;medicine:string;form:string;unit:string;batch:string;expiry:string;stock:number;rate:number;threshold:number;}
export interface CartLine {batchId:string;quantity:number;}
export function saleTotal(cart:CartLine[],stock:Batch[],today:string,discount:number){
 if(!cart.length)throw new Error('Add at least one item.');
 if(!Number.isFinite(discount)||discount<0)throw new Error('Enter a valid discount.');
 const seen=new Set<string>();let subtotal=0;
 for(const l of cart){const b=stock.find(b=>b.id===l.batchId);if(!b||seen.has(l.batchId))throw new Error('Invalid or duplicate batch.');seen.add(l.batchId);if(b.expiry<today)throw new Error('Expired stock cannot be dispensed.');if(!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>b.stock)throw new Error('Quantity must be a whole number within available stock.');subtotal+=Math.round(b.rate*100)*l.quantity;}
 const off=Math.round(discount*100);if(off>subtotal)throw new Error('Discount cannot exceed subtotal.');return {subtotal,discount:off,total:subtotal-off};
}
export function validateReturn(quantity:number,sold:number,returned:number){if(!Number.isInteger(quantity)||quantity<1||quantity>sold-returned)throw new Error('Return quantity exceeds the remaining sold quantity.');}
