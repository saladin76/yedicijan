import "server-only";

import { certificateParameterSlots, hasUnsupportedWaqfDonationButton } from "../templates/donation-link-parameters";

export async function donationTemplateValues(input:{componentsSchema:unknown;scopedNames:Record<string,string>;values:Record<string,string|null|undefined>;donationId?:string|null;recipientUserId?:string|null}):Promise<{ok:true;values:Record<string,string|null|undefined>}|{ok:false;reason:string}>{
  const trustedOrigin=process.env.NEXT_PUBLIC_SITE_URL || "https://www.yedicihan.org";
  if(hasUnsupportedWaqfDonationButton(input.componentsSchema,input.scopedNames,trustedOrigin)){
    return{ok:false,reason:"DONATION_WAQF_LINK_REQUIRES_CERTIFICATE_ID"};
  }
  const slots=certificateParameterSlots(input.componentsSchema,input.scopedNames,trustedOrigin);
  if(!slots.length)return{ok:true,values:input.values};
  // Yedicihan: donations carry no guest access token and there are no public certificate/receipt document
  // routes, so a template with a document button cannot be sent with a working link.
  return{ok:false,reason:"DONATION_DOCUMENT_ACCESS_TOKEN_UNAVAILABLE"};
}
