// Ported from Minber al-Aqsa: the source-classifier cases of donation-followup. The refund/void ledger,
// renewal-ordinal, recurring-attribution, cart-cadence and checkout cases are not brought (payment code
// and recurring donations are not ported to Yedicihan).
import test from "node:test";
import assert from "node:assert/strict";
import { detectDonationSource } from "../../lib/attribution/detect-source";
import { computeOverview, type AggregateDonationInput } from "../../lib/attribution/aggregate";
import { resolveAttribution } from "../../lib/tracking/attribution-resolver";

const sourceInput=(attribution:Record<string,unknown>|null)=>({attribution,status:"PAID",conversionEventsSentAt:new Date(),conversionFailedEventsSentAt:null});
test("missing source data is unknown in both resolvers rather than proven non-ad or direct traffic",()=>{
  assert.equal(detectDonationSource(sourceInput(null)).status,"unknown");
  assert.equal(resolveAttribution(sourceInput({})).status,"unknown");
  assert.equal(resolveAttribution(sourceInput({source_capture:"direct"})).status,"direct");
});
for(const [field,platform] of [["gbraid","google"],["wbraid","google"],["twclid","x"],["scclid","snapchat"],["li_fat_id","linkedin"],["rdt_cid","reddit"]])test(`${field} survives platform detection in both resolvers`,()=>{
  const input=sourceInput({[field]:"native-click"});assert.equal(detectDonationSource(input).platform,platform);assert.equal(resolveAttribution(input).platform,platform);
});
test("campaign/channel details are preserved even when the source is not an advertising platform",()=>{
  const result=detectDonationSource(sourceInput({utm_source:"whatsapp",utm_medium:"message",utm_campaign:"Gaza November",ad_group_name:"Returning donors"}));
  assert.equal(result.sourceLabel,"whatsapp");assert.equal(result.campaignName,"Gaza November");assert.ok(result.sourceDetails.some(row=>row.value==="Returning donors"));
});
test("a Facebook click alone does not certify paid advertising; conflicting platforms cannot be verified",()=>{
  const facebook=sourceInput({fbclid:"click",fbp:"cookie",fbc:"cookie"});
  assert.notEqual(detectDonationSource(facebook).status,"verified");assert.notEqual(resolveAttribution(facebook).status,"verified");
  const conflict=sourceInput({utm_source:"google_ads",utm_medium:"cpc",fbclid:"click"});
  assert.equal(detectDonationSource(conflict).status,"tracking-error");assert.equal(resolveAttribution(conflict).status,"tracking_issue");
});
test("unknown and ambiguous acquisition revenue is neither advertising nor proven non-ad, and total paid revenue stays intact",()=>{
  const make=(id:string,amount:number,attribution:Record<string,unknown>|null):AggregateDonationInput=>({id,status:"PAID",createdAt:new Date(),paidAt:new Date(),amountUSD:amount,amount,totalAmount:amount,currency:"USD",attribution,conversionEventsSentAt:new Date(),conversionFailedEventsSentAt:null,donorId:id,donorCountryCode:null,isFirstEverDonation:true});
  const result=computeOverview([make("paid",20,{utm_source:"google_ads",gclid:"native"}),make("direct",5,{source_capture:"direct"}),make("unknown",10,null),make("ambiguous",7,{utm_source:"unclassified-campaign"})]);
  assert.equal(result.adRevenueUSD,20);assert.equal(result.organicRevenueUSD,5);assert.equal(result.unattributedRevenueUSD,17);assert.equal(result.totalRevenueUSD,42);assert.equal(result.paidUnattributedCount,2);
});

