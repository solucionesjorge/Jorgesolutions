'use strict';
const assert = require('node:assert/strict');
const {matchesModel,matchesProduct}=require('../lib/product-search');
for (const group of [['mk','gc6','s6'],['fc','emgrand-718','718','ec7']]) for(const model of group) for(const query of group){
 const p={brand:'geely',model,name:'Bomba de agua'};
 assert(matchesModel(p,query,'geely'),model+' filter '+query);
 assert(matchesProduct(p,'bomba '+query,[],[]),model+' search '+query);
}
assert(!matchesModel({brand:'geely',model:'ck'},'mk','geely'));
assert(!matchesModel({brand:'kia',model:'mk'},'gc6','kia'));
assert(!matchesProduct({brand:'geely',model:'ck',name:'Bomba'},'bomba fc',[],[]));
console.log('OK familias Geely');
