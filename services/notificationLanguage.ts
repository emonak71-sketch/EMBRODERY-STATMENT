export function notificationText(
  notice:{title:string;body:string;payload?:Record<string,unknown>},
  language:'en'|'bn', translate:(text:string)=>string
) {
  if(language==='en')return {title:notice.title,body:notice.body};
  const payload=notice.payload||{};
  if(payload.kind==='attendance_reminder'){
    const session=payload.session==='morning'?'সকালের':'রাতের';
    return {title:'হাজিরার রিমাইন্ডার',body:session+' হাজিরা এখনো অসম্পূর্ণ। অনুগ্রহ করে লিখুন।'};
  }
  if(payload.kind==='salary_review' && notice.title.startsWith('Salary increment review:')){
    const name=notice.title.slice('Salary increment review:'.length).trim();
    const raw=typeof payload.review_due_date==='string'?payload.review_due_date:'';
    const date=raw?new Date(raw+'T12:00:00'):null;
    const due=date&&!Number.isNaN(date.getTime())?date.toLocaleDateString('bn-BD'):raw;
    return {
      title:'বেতন বৃদ্ধির পর্যালোচনা: '+name,
      body:name+'-এর বার্ষিক বেতন পর্যালোচনার তারিখ '+due+'। ১৫ দিন আগে স্মরণ করানো হয়। আপনি অনুমোদন দিলেই বেতন বদলাবে।'
    };
  }
  if(notice.title==='Your Pro access is activated' && typeof payload.days==='number' && typeof payload.ends_at==='string'){
    const expiry=new Date(payload.ends_at);
    if(!Number.isNaN(expiry.getTime()))return {
      title:translate(notice.title),
      body:'আপনার '+payload.days.toLocaleString('bn-BD')+' দিনের প্রো অ্যাক্সেস চালু হয়েছে। মেয়াদ শেষ হবে '+expiry.toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})+' (বাংলাদেশ সময়)।'
    };
  }
  return {title:translate(notice.title),body:translate(notice.body)};
}
