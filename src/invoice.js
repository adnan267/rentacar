// A4 invoice: always ONE page. Left: customer, rental, documents, terms, signatures. Right: big car photos.
// Pictures are made smaller and put inside the page (phone files cannot be linked from a PDF).
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { DEVELOPER, DEVELOPER_SITE, APP_NAME } from './config';

const R = n => 'Rs. ' + Math.round(n || 0).toLocaleString('en-US');
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const show = s => String(s || '').split('-').reverse().join('-');
export const SIDES = [['front', 'Front'], ['back', 'Back'], ['left', 'Left side'], ['right', 'Right side']];
const DOCS = [['cnic_front', 'CNIC front'], ['cnic_back', 'CNIC back'], ['lic_front', 'Licence front'], ['lic_back', 'Licence back']];

const pic64 = async (uri, w) => { try {
  if (!uri || !(await FileSystem.getInfoAsync(uri)).exists) return null;
  const r = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: w } }], { compress: 0.62, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return 'data:image/jpeg;base64,' + r.base64; } catch (e) { return null; } };
const load = async (list, obj, w) => Promise.all(list.map(async ([k, l]) => [l, await pic64(obj && obj[k], w)]));

// Builds the HTML. b: booking, lines: [[label, value]], rem: balance (null = worked out at return), cu: customer.
// pics (optional) can be passed in by tests instead of reading phone files.
export async function invoiceHtml({ co, b, no, lines, rem, cu, pics }) {
  const ph = (cu && cu.photos) || {};
  const P = pics || {
    face: await pic64(ph.photo, 400), docs: await load(DOCS, ph, 500),
    out: await load(SIDES, b.carPhotos, 900), back: await load(SIDES, b.retPhotos, 900) };
  const docs = P.docs.filter(x => x[1]), hasOut = P.out.some(x => x[1]), hasBack = P.back.some(x => x[1]);
  const h = b.handedOver, r = b.ret, site = DEVELOPER_SITE.replace(/^https?:\/\//, '');
  // Car photos get the whole right column: taller when there is only one set.
  const tall = hasOut && hasBack ? 168 : 250;
  const carSet = (title, items, note) => `<div class="set"><h3>${esc(title)}</h3>${note ? `<div class="note">${esc(note)}</div>` : ''}<div class="g2">${items.map(([l, src]) =>
    `<div class="cp">${src ? `<img src="${src}" style="height:${tall}px"/>` : `<div class="none" style="height:${tall}px">No photo</div>`}<div>${esc(l)}</div></div>`).join('')}</div></div>`;
  const row = x => `<tr><td class="k">${esc(x[0])}</td><td class="v">${esc(x[1])}</td></tr>`;
  const balance = b.cancelled ? 'Booking cancelled' : rem === null ? 'Balance at return (' + R(b.rate) + ' / day)' : (b.returned ? 'Balance' : 'Remaining') + ': ' + R(rem);
  const right = hasOut || hasBack ? `${hasOut ? carSet('Car at handover', P.out, h ? `Odometer ${h.odometer} km · Fuel ${h.fuel} · ${show(String(h.at).slice(0, 10))}` : '') : ''}
      ${hasBack ? carSet('Car at return', P.back, r ? `Odometer ${r.odometer} km · Fuel ${r.fuel} · ${show(r.date || '')}` : '') : ''}`
    : `<div class="set"><h3>Car photos</h3><div class="note">No car photos were taken for this booking.</div></div>`;

  return `<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/><style>
  @page { size: A4; margin: 9mm; } * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; } html, body { margin: 0; padding: 0; }
  body { font-family: sans-serif; font-size: 10.5px; color: #222; }
  #page { width: 100%; height: 277mm; overflow: hidden; display: flex; flex-direction: column; }
  .top { background: #C62828; color: #fff; padding: 10px 14px; border-radius: 10px; display: flex; align-items: center; gap: 12px; }
  .top img { height: 54px; max-width: 110px; background: #fff; border-radius: 8px; padding: 3px; } .top h1 { margin: 0; font-size: 20px; } .top .inv { margin-left: auto; text-align: right; }
  .cols { display: flex; gap: 12px; flex: 1; min-height: 0; margin-top: 4px; } .left { width: 43%; display: flex; flex-direction: column; } .right { width: 57%; }
  h3 { color: #C62828; border-bottom: 2px solid #C62828; padding-bottom: 2px; margin: 9px 0 5px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; } td { padding: 3px 4px; border-bottom: 1px solid #eee; vertical-align: top; } td.k { color: #666; } td.v { text-align: right; font-weight: bold; }
  .cust { display: flex; gap: 8px; align-items: flex-start; } .cust table { flex: 1; } .face { width: 78px; height: 94px; object-fit: cover; border-radius: 6px; border: 1px solid #ccc; }
  .total { text-align: right; font-size: 15px; color: #C62828; font-weight: bold; margin-top: 5px; }
  .docs { display: flex; flex-wrap: wrap; gap: 5px; } .doc { width: calc(50% - 3px); text-align: center; color: #555; font-size: 9px; } .doc img { width: 100%; height: 72px; object-fit: cover; border-radius: 5px; border: 1px solid #ddd; }
  .g2 { display: flex; flex-wrap: wrap; gap: 6px; } .cp { width: calc(50% - 3px); text-align: center; color: #444; font-size: 10px; font-weight: bold; }
  .cp img { width: 100%; object-fit: cover; border-radius: 6px; border: 1px solid #ccc; display: block; } .none { border: 1px dashed #ccc; border-radius: 6px; color: #aaa; display: flex; align-items: center; justify-content: center; }
  .note { color: #555; margin-bottom: 4px; } .terms { color: #555; font-size: 9px; line-height: 1.4; }
  .grow { flex: 1; } .sign { display: flex; justify-content: space-between; margin-top: 26px; } .sign div { width: 46%; border-top: 1px solid #333; text-align: center; padding-top: 3px; font-size: 9.5px; }
  .foot { display: flex; justify-content: space-between; color: #888; font-size: 8.5px; border-top: 1px solid #eee; padding-top: 4px; margin-top: 6px; } .foot b { color: #C62828; }
  .stamp { color: #B71C1C; border: 2px solid #B71C1C; border-radius: 6px; padding: 2px 8px; font-weight: bold; display: inline-block; margin-top: 3px; }
  </style></head><body><div id="page">
  <div class="top">${co.logo ? `<img src="${co.logo}"/>` : ''}<div><h1>${esc(co.name)}</h1><div>${esc([co.address, co.phone].filter(Boolean).join(' · '))}</div></div>
    <div class="inv"><b>RENTAL INVOICE</b><br/>${esc(no)}<br/>${esc(show(b.date))}${b.cancelled ? '<br/><span class="stamp" style="background:#fff">CANCELLED</span>' : ''}</div></div>
  <div class="cols"><div class="left">
    <h3>Customer</h3><div class="cust"><table>${[['Name', b.name], ['CNIC', b.cnic], ['Mobile', b.mobile], ...(cu && cu.address ? [['Address', cu.address]] : [])].map(row).join('')}</table>${P.face ? `<img class="face" src="${P.face}"/>` : ''}</div>
    <h3>Rental</h3><table>${lines.filter(x => !['Customer', 'CNIC', 'Mobile'].includes(x[0])).map(row).join('')}</table>
    <div class="total">${esc(balance)}</div>
    ${docs.length ? `<h3>Customer documents</h3><div class="docs">${docs.map(([l, src]) => `<div class="doc"><img src="${src}"/><div>${esc(l)}</div></div>`).join('')}</div>` : ''}
    <div class="grow"></div>
    <h3>Terms</h3><div class="terms">1. The customer is responsible for the car, traffic fines and any damage during the rental.<br/>2. Rent is charged per day from pick-up to return. Damage, fuel and other charges are taken from the security deposit first.<br/>3. The car must be returned in the same condition as in the handover photos and video.</div>
    <div class="sign"><div>Customer signature</div><div>For ${esc(co.name)}</div></div>
  </div><div class="right">${right}</div></div>
  <div class="foot"><span>Invoice made with ${esc(APP_NAME)}</span><span>Software developed by <b>${esc(DEVELOPER)}</b> · ${esc(site)}</span></div>
  </div><script>/* never let it spill onto a 2nd page: shrink to fit if needed */
  (function(){var p=document.getElementById('page'),H=1045;p.style.height='auto';var s=p.scrollHeight;if(s>H){var z=H/s;p.style.zoom=z;p.style.height=(H/z)+'px';}else{p.style.height='277mm';}})();</script></body></html>`;
}
