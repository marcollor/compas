// Tracking: every record keeps its slot (a, b). A longer real time than the
// slot allows is kept in "real" so that it never overlaps other sessions.
export const realMinutes=l=>l.real??(l.b>l.a?l.b-l.a:l.m)
export const nowMinutes=()=>{const t=new Date();return t.getHours()*60+t.getMinutes()}
export const longTime=m=>[Math.floor(m/60)?Math.floor(m/60)+' h':'',m%60||!m?m%60+' min':''].filter(Boolean).join(' ')
