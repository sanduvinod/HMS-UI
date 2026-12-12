export interface Service {apiId?:string; id:string; name:string; category:string; price:number;}
export interface BillLine extends Service {quantity:number;}
export const services: Service[] = [];
export function toPaise(value:number){return Math.round(value*100)}
export function calculate(lines:BillLine[],discount:number){
 if(!Number.isFinite(discount)||discount<0)throw new Error('Enter a valid discount.');
 if(lines.some(x=>!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>99||!Number.isFinite(x.price)||x.price<0))throw new Error('Quantity must be 1 to 99.');
 const subtotal=lines.reduce((sum,x)=>sum+toPaise(x.price)*x.quantity,0);const off=toPaise(discount);
 if(off>subtotal)throw new Error('Discount cannot exceed the subtotal.');
 return {subtotal,discount:off,total:subtotal-off};
}
export function balance(total:number,paid:number){const p=toPaise(paid);if(!Number.isFinite(paid)||paid<0||p>total)throw new Error('Payment must be between zero and the bill total.');return {paid:p,due:total-p};}
