function analyse(x) {
  const n=(k,max)=>{if(x[k]==null||x[k]===''||!Number.isFinite(Number(x[k]))||Number(x[k])<0||Number(x[k])>max)throw Error('Invalid '+k);return Number(x[k]);};
  const area=n('area',100000), rain=n('rain',1000), wet=n('wet',100), efficiency=n('efficiency',100)/100, capacity=n('capacity',1e8), demand=n('demand',1e7), tariff=n('tariff',10000), head=n('head',500), hydro=n('hydro',100)/100;
  const collection=area*rain*efficiency, days=Math.round(365*wet/100);
  // Illustrative evenly distributed rainy days; empty tank at start, collection before daily use.
  let stored=0, used=0, overflow=0, covered=0;
  for(let d=0;d<365;d++){
    if(Math.floor((d+1)*days/365)>Math.floor(d*days/365))stored+=collection;
    overflow+=Math.max(0,stored-capacity);stored=Math.min(stored,capacity);
    const take=Math.min(stored,demand);used+=take;stored-=take;if(demand>0&&take>=demand)covered++;
  }
  return {days,collection,annualCollection:collection*days,used,overflow,stored,covered,savings:used/1000*tariff,coverage:demand?100*used/(365*demand):null,energy:collection*days*9.81*head*hydro/3600000,recommendation:overflow>0?'Consider storage sizing and approved overflow drainage.': 'No overflow in this illustrative schedule. Check actual storm patterns.',waterAdvice:'Use suitable treatment for intended non-potable uses. Do not assume collected rainwater is safe to drink.'};
}
module.exports={analyse};
