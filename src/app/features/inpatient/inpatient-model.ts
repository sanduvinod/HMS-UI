export type BedState='Available'|'Occupied'|'Cleaning required'|'Out of service';
export interface Bed {apiId?:string;id:string;ward:string;rate:number;state:BedState;}
export interface Charge {apiId?:string;id:number;name:string;rate:number;units:number;date?:string;category?:string;}
export function billTotals(charges:Charge[],deposits:number[]){
 if(charges.some(c=>!Number.isFinite(c.rate)||c.rate<0||!Number.isInteger(c.units)||c.units<1||c.units>99))throw new Error('Use a valid rate and quantity from 1 to 99.');
 if(deposits.some(p=>!Number.isFinite(p)||p<=0))throw new Error('Enter a positive deposit.');
 const total=charges.reduce((sum,c)=>sum+Math.round(c.rate*100)*c.units,0);
 const paid=deposits.reduce((sum,p)=>sum+Math.round(p*100),0);
 return {total,paid,due:Math.max(total-paid,0),refund:Math.max(paid-total,0)};
}
export function assertAvailable(bed:Bed|undefined){if(!bed||bed.state!=='Available')throw new Error('Choose an available bed.');}
