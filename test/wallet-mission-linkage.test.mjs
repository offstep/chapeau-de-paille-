import test from "node:test";
import assert from "node:assert/strict";
import { validateWalletRequest } from "../src/domain/wallet.mjs";

const missionId="11111111-1111-4111-8111-111111111111";

test("wallet requests preserve an optional mission reference",()=>{
  const request=validateWalletRequest({requestType:"expense",amount:"25.00",currency:"USD",reason:"Paiement lié à une mission précise",missionId});
  assert.equal(request.missionId,missionId);
  const unlinked=validateWalletRequest({requestType:"expense",amount:"25.00",currency:"USD",reason:"Paiement sans mission associée"});
  assert.equal(unlinked.missionId,null);
});

test("wallet request rejects malformed mission references",()=>{
  assert.throws(()=>validateWalletRequest({requestType:"expense",amount:"25.00",currency:"USD",reason:"Paiement lié à une mission précise",missionId:"not-a-uuid"}),/mission invalide/i);
});
