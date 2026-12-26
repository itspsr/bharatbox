export const copy = {
  en:{palette:'Command palette',search:'Search files, notes, sheets or actions',help:'Keyboard shortcuts',upload:'Upload files',folder:'New folder',note:'New note',sheet:'New sheet',settings:'Settings',theme:'Switch theme',language:'Switch language',empty:'No matching commands or items.',failed:'Some results could not be loaded. Try again.',loading:'Loading',close:'Close',folderFail:'Folder could not be created. Try again.',retry:'Try again',workspaceError:'This part of BharatBox could not open. Your saved files are unchanged.'},
  hi:{palette:'झटपट काम और खोज',search:'फ़ाइलें, नोट्स, शीट्स या काम खोजें',help:'कीबोर्ड शॉर्टकट',upload:'फ़ाइलें अपलोड करें',folder:'नया फ़ोल्डर',note:'नया नोट',sheet:'नई शीट',settings:'सेटिंग्स',theme:'थीम बदलें',language:'भाषा बदलें',empty:'इस नाम से कुछ नहीं मिला।',failed:'कुछ नतीजे नहीं आ पाए। फिर कोशिश करें।',loading:'लोड हो रहा है',close:'बंद करें',folderFail:'फ़ोल्डर नहीं बन पाया। दोबारा कोशिश करें।',retry:'फिर कोशिश करें',workspaceError:'BharatBox का यह हिस्सा नहीं खुल पाया। आपकी सेव की हुई फ़ाइलें वैसी ही हैं।'},
  hinglish:{palette:'Quick kaam aur search',search:'Files, notes, sheets ya koi action khojo',help:'Keyboard shortcuts',upload:'Files upload karo',folder:'Naya folder',note:'Naya note',sheet:'Nayi sheet',settings:'Settings',theme:'Theme badlo',language:'Language badlo',empty:'Is naam se kuch nahi mila.',failed:'Kuch results nahi aaye. Phir try karo.',loading:'Load ho raha hai',close:'Band karo',folderFail:'Folder nahi ban paya. Phir try karo.',retry:'Phir try karo',workspaceError:'BharatBox ka yeh hissa nahi khula. Tumhari saved files waise hi hain.'},
} satisfies Record<string,Record<string,string>>;
export type Language = keyof typeof copy;
export const languages:Language[]=['en','hi','hinglish'];
export function language(value:string|null):Language {
  return value==='hi'||value==='hinglish'?value:'en';
}
