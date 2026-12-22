// Standalone geometry and studio lighting for the asset flow in the offline replay.
// Compile with clang++ -O3 -std=c++17 objects.cpp -lz -o render
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>
#include <zlib.h>

using namespace std;
struct Vec {
    double x,y,z;
    Vec operator+(Vec q)const{return {x+q.x,y+q.y,z+q.z};}
    Vec operator-(Vec q)const{return {x-q.x,y-q.y,z-q.z};}
    Vec operator*(Vec q)const{return {x*q.x,y*q.y,z*q.z};}
    Vec operator*(double t)const{return {x*t,y*t,z*t};}
};
const Vec white={1,1,1};
inline double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline double norm(Vec a){return sqrt(dot(a,a));}
inline Vec unit(Vec a){return a*(1./max(1e-10,norm(a)));}
inline double sat(double x){return clamp(x,0.,1.);}
inline double curve(double x){x=sat(x);return x*x*(3-2*x);}
inline double length2(double x,double y){return sqrt(x*x+y*y);}
inline double intersect(double a,double b){return length2(max(a,0.),max(b,0.))+min(0.,max(a,b));}
inline double ext(double d,double z,double h,double r){return intersect(d+r,abs(z)-h+r)-r;}
inline double box2(double x,double y,double w,double h,double r){
    return intersect(abs(x)-w+r,abs(y)-h+r)-r;
}
inline double slab(Vec p,double w,double h,double t,double r,double bevel){
    return ext(box2(p.x,p.y,w,h,r),p.z,t,bevel);
}
inline double line(double x,double y,double ax,double ay,double bx,double by){
    x-=ax;y-=ay;bx-=ax;by-=ay;
    double t=sat((x*bx+y*by)/(bx*bx+by*by));
    return length2(x-t*bx,y-t*by);
}
inline void rotate(double &a,double &b,double ang){
    double t=ang*0.01745329252,A=cos(t),B=sin(t),x=a;
    a=x*A-b*B; b=x*B+b*A;
}
struct Pose{
    double yaw,pitch,roll,size;
    Vec local(Vec p)const{rotate(p.x,p.y,-roll);rotate(p.y,p.z,-pitch);rotate(p.z,p.x,-yaw);return p;}
    Vec world(Vec p)const{rotate(p.z,p.x,yaw);rotate(p.y,p.z,pitch);rotate(p.x,p.y,roll);return p;}
};
enum Material{Black,Steel,Ice,Blue,Indigo,Cobalt,Lilac,Purple,UV,Yellow,Gray,Glass,Mint,Coral};
struct Hit{
    double d=10;
    Material m=Black;
    void put(double f,Material t){if(f<d){d=f;m=t;}}
};
enum Object{USDC,Shielded,Wallet,Permit,Batch,Vault,Share,Unlocked,Blocked,Limit,Payday};
struct Asset{Object id; const char *name; Pose pose;};
Asset all[]={
    {USDC,"usdc",{34,15,-14,1.21}}, {Shielded,"private",{-32,16,12,1.21}},
    {Wallet,"wallet",{-29,20,6,1.32}}, {Permit,"permit",{-28,16,10,1.23}},
    {Batch,"batch",{-40,26,0,1.31}},{Vault,"vault",{-34,22,0,1.33}},
    {Share,"shares",{29,18,-10,1.22}},{Unlocked,"allowed",{-29,14,9,1.22}},
    {Blocked,"denied",{-29,14,9,1.22}},{Limit,"limit",{-28,17,8,1.23}},
    {Payday,"payday",{-26,16,6,1.08}}
};
// Raised, curved dollar symbol. Two cubic arcs form each half.
inline double dollar(double x,double y){
    if(y<0){x=-x;y=-y;}
    double a=line(x,y,0,.393,0,.307);
    static const double pts[][2]={{.194,.164},{.177,.208},{.14,.258},{.085,.287},{.026,.298},{-.05,.296},{-.118,.275},{-.174,.233},{-.197,.175},{-.197,.126},{-.18,.084},{-.145,.047},{-.08,.018},{0,0},{.072,-.018}};
    for(int i=1;i<15;++i)a=min(a,line(x,y,pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1]));
    return a-.061;
}
inline double check(double x,double y){
    return min(line(x,y,-.32,-.01,-.106,-.218),line(x,y,-.106,-.218,.326,.244))-.066;
}
inline double mark(double x,double y){
    double left=max(abs(x-.43*y+.322)-.097,abs(y)-.32);
    double mid=max(abs(x-.43*y+.014)-.097,abs(y)-.32);
    double right=max(abs(x+.43*y-.276)-.097,abs(y)-.32);
    return min({left,mid,right});
}
Hit coin(Vec p,Object k){
    const bool usd=k==USDC, no=k==Blocked, grant=k==Unlocked, share=k==Share;
    double x=p.x,y=p.y,z=p.z,r=length2(x,y);
    Material base=usd?Blue:no||grant?Black:Purple, rim=usd?Cobalt:no||grant?Gray:UV,
        light=usd?Ice:no?Coral:grant?Mint:Lilac;
    Hit h;
    h.put(ext(r-.99,z,.156,.037),rim);
    if(r>.9&&abs(z)<.14){
        double flutes=cos(atan2(y,x)*136.);
        h.put(ext(r-.995-.004*flutes,z,.092,.008),usd?Blue:rim);
    }
    h.put(ext(r-1.,abs(z)-.118,.019,.012),light);
    h.put(ext(r-.974,z,.180,.027),usd?Blue:rim);
    h.put(ext(r-.933,z-.157,.04,.019),light);
    h.put(ext(r-.899,z-.179,.03,.016),base);
    h.put(ext(abs(r-.833)-.006,z-.208,.006,.003),rim);
    if(z<.1||r>.92){return h;}
    if(usd){
        double arc=abs(r-.627)-.058;
        if(abs(x)<.237)arc=length2(abs(x)-.237,abs(y)-.5805)-.058;
        h.put(ext(arc,z-.214,.043,.018),Ice);
        if(r<.535)h.put(ext(dollar(x,y),z-.214,.046,.017),Ice);
    }else{
        double edge=abs(r-.747);
        if(edge<.06){
            double t=atan2(y,x)*48.;
            h.put(ext(max(edge-.021,-.015*cos(t)),z-.211,.006,.002),light);
        }
        if(share){
            double hex=max(abs(y),abs(x)*.866+abs(y)*.5);
            h.put(ext(abs(hex-.483)-.039,z-.223,.044,.017),Ice);
            h.put(ext(mark(x*1.95,y*1.95)*.5,z-.23,.052,.014),Lilac);
        }else if(grant){
            h.put(ext(check(x*.8,y*.8),z-.222,.05,.016),light);
        }else if(no){
            h.put(ext(abs(r-.42)-.056,z-.222,.046,.016),light);
            h.put(ext(line(x,y,.29,.29,-.29,-.29)-.055,z-.222,.046,.016),light);
        }else{
            double shackle=y>.18?abs(length2(x,y-.18)-.234):line(abs(x),y,.234,.18,.234,.016);
            h.put(ext(shackle-.06,z-.244,.055,.034),Ice);
            double body=box2(x,y+.17,.394,.296,.074);
            double hole=min(length2(x,y+.137)-.091,box2(x,y+.225,.041,.09,.015));
            h.put(ext(max(body,-hole),z-.254,.078,.026),Ice);
            h.put(ext(body,z-.205,.041,.014),Indigo);
        }
    }
    return h;
}
Hit wallet(Vec p){
    Hit h;
    h.put(slab(p-Vec{0,0,-.139},.91,.612,.128,.13,.06),Black);
    h.put(slab(p-Vec{0,.073,-.015},.872,.589,.046,.111,.022),Steel);
    Vec card=p-Vec{-.03,.158,.039};rotate(card.x,card.y,-7);
    h.put(slab(card,.812,.532,.035,.095,.017),Blue);
    h.put(slab(card-Vec{.15,.42,.032},.5,.018,.006,.012,.003),Ice);
    h.put(slab(p-Vec{0,.031,.087},.88,.595,.03,.105,.017),Yellow);
    h.put(slab(p-Vec{0,-.012,.179},.92,.588,.099,.125,.046),Gray);
    h.put(slab(p-Vec{0,-.012,.207},.897,.57,.083,.114,.044),Black);
    double x=p.x+.343,y=p.y-.052,z=p.z;
    h.put(ext(mark(x*1.62,y*1.62)*.614,z-.297,.02,.008),Yellow);
    h.put(slab(p-Vec{.735,.015,.045},.239,.215,.324,.078,.056),Steel);
    h.put(slab(p-Vec{.68,.016,.329},.312,.219,.067,.083,.03),Gray);
    h.put(slab(p-Vec{.644,.016,.37},.24,.177,.034,.064,.021),Black);
    h.put(ext(length2(p.x-.55,p.y-.016)-.079,z-.405,.011,.007),Yellow);
    for(int i=0;i<5;i++)h.put(ext(box2(x+.242-.104*i,y+.394,.027,.014,.006),z-.292,.005,.002),Steel);
    return h;
}
Hit permit(Vec p,bool limit){
    Hit h;
    h.put(slab(p-Vec{-.079,.078,-.084},.62,.789,.07,.111,.023),limit?Blue:Purple);
    h.put(slab(p,.635,.805,.059,.11,.029),Steel);
    h.put(slab(p-Vec{0,0,.048},.623,.789,.037,.107,.019),Black);
    h.put(ext(box2(p.x,p.y-.286,.46,.344,.064),p.z-.084,.019,.014),Gray);
    if(limit){
        h.put(ext(check(p.x*1.48,(p.y-.286)*1.48)*.675,p.z-.111,.031,.012),Yellow);
    }else{
        double x=p.x,y=p.y-.27;
        double sig=min({line(x,y,-.34,-.065,-.127,.18),line(x,y,-.127,.18,-.195,-.159),line(x,y,-.195,-.159,.022,.097),line(x,y,.022,.097,.022,-.067),line(x,y,.022,-.067,.142,.043),line(x,y,.142,.043,.169,-.018),line(x,y,.169,-.018,.325,-.018)});
        h.put(ext(sig-.024,p.z-.109,.021,.011),Lilac);
    }
    for(int i=0;i<3;i++){
        h.put(ext(box2(p.x+.084*i,p.y+.227+.147*i,.429-i*.084,.024,.021),p.z-.091,.011,.007),i==0?Ice:Steel);
    }
    return h;
}
Hit batch(Vec p){
    Hit h;
    for(int i=-1;i<2;++i){
        Vec q={p.x,p.z,p.y-i*.374};
        h.put(slab(q,.687,.687,.112,.099,.044),Purple);
        h.put(slab(q,.679,.679,.115,.098,.035),UV);
        h.put(slab(q,.672,.672,.04,.104,.027),Black);
        h.put(slab(q-Vec{0,0,.056},.682,.682,.013,.105,.006),Lilac);
        h.put(slab(q-Vec{0,0,.099},.596,.596,.03,.068,.018),Indigo);
        h.put(ext(box2(q.x-.446,q.z,.085,.014,.007),q.y-.687,.014,.008),Ice);
    }
    h.put(ext(mark(p.x*1.22,-p.z*1.22)*.81,p.y-.503,.036,.012),Lilac);
    return h;
}
Hit vault(Vec p){
    Hit h;
    h.put(slab(p,.704,.704,.704,.123,.119),Gray);
    for(int i=0;i<3;i++){
        Vec q={p.x,p.y,p.z-.406+.278*i};
        h.put(slab(q,.711,.711,.115,.133,.029),Black);
        h.put(slab(q-Vec{0,0,-.128},.706,.706,.01,.122,.006),Blue);
    }
    h.put(slab(p-Vec{0,0,.663},.686,.686,.078,.133,.052),Steel);
    h.put(slab(p-Vec{0,0,.715},.637,.637,.043,.103,.024),Black);
    double x=p.x,y=p.y,z=p.z,r=length2(x,y);
    h.put(ext(r-.507,z-.776,.05,.022),Blue);
    h.put(ext(r-.461,z-.814,.062,.032),Gray);
    h.put(ext(r-.39,z-.85,.05,.015),Black);
    h.put(ext(r-.278,z-.887,.082,.022),Cobalt);
    for(int i=0;i<6;i++) {
        rotate(x,y,60);
        h.put(ext(box2(x,y-.297,.026,.13,.014),z-.913,.022,.01),Steel);
    }
    h.put(ext(r-.213,z-.95,.039,.023),Blue);
    h.put(ext(mark(x*3.71,y*3.71)*.266,z-.99,.014,.005),Ice);
    return h;
}
Hit payday(Vec p){
    Hit h;
    const double x=p.x,y=p.y,z=p.z;
    h.put(slab(p-Vec{0,-.055,0},.791,.716,.192,.15,.076),Steel);
    h.put(slab(p-Vec{0,-.055,.084},.783,.699,.156,.141,.064),Black);
    h.put(slab(p-Vec{0,.449,.062},.797,.221,.199,.095,.052),Mint);
    for(int dir:{-1,1}){
        const double a=x-dir*.406;
        h.put(ext(length2(a,y-.5)-.103,z-.256,.018,.012),Black);
        h.put(ext(box2(a,y-.635,.059,.197,.056),z-.243,.067,.041),Steel);
    }
    // Three rows of calendar dates, one selected payday.
    for(int i=0;i<4;i++)for(int j=0;j<3;j++){
        double d=box2(x-.295*(i-1.5),y-.043+.294*j,.096,.076,.032);
        if(i==2&&j==1){
            h.put(ext(length2(x-.1475,y+.251)-.177,z-.27,.045,.02),Mint);
            h.put(ext(check((x-.1475)*3.95,(y+.251)*3.95)*.253,z-.315,.012,.006),Black);
        }else h.put(ext(d,z-.243,.019,.012),Ice);
    }
    return h;
}
Hit scene(Vec p,Object k){
    switch(k){
        case Payday:return payday(p);
        case Wallet:return wallet(p);
        case Permit:case Limit:return permit(p,k==Limit);
        case Batch:return batch(p);
        case Vault:return vault(p);
        default:return coin(p,k);
    }
}
// Soft-box reflections, ambient contact and microfacet variation.
Vec shade(Vec p,Material m,const Asset &a,int ix,int iy){
    double e=.0016;
    auto d=[&](double x,double y,double z){return scene(p+Vec{x,y,z},a.id).d;};
    Vec n=unit({d(e,0,0)-d(-e,0,0),d(0,e,0)-d(0,-e,0),d(0,0,e)-d(0,0,-e)});
    double ao=1.;
    for(double dist:{.026,.092,.218}){
        ao*=.69+.31*sat(scene(p+n*dist,a.id).d/dist);
    }
    Vec N=a.pose.world(n);
    Vec P=a.pose.world(p);
    Vec v=unit({-.14*P.x,-.14*P.y,1.});
    double f=pow(1.-sat(dot(v,N)),3.);
    Vec R=N*(2*dot(v,N))-v;
    Vec hue={.73,.79,1.};
    if(a.id==USDC||a.id==Vault)hue={.35,.61,1};
    if(a.id==Shielded||a.id==Batch||a.id==Share)hue={.66,.35,1};
    double grad=sat(.53+P.y*.36-P.x*.34);
    double diff=.25+.64*sat(dot(N,unit({-.62,.88,.68})))+.14*sat(dot(N,unit({.87,-.23,.31})));
    double edge=pow(1.-sat(N.z),2);
    Vec color,shine=white;
    double metal=.4;
    switch(m){
        case Blue:color={.028,.24,.89};shine={.34,.83,1};metal=.47;break;
        case Cobalt:color={.015,.043,.245};shine={.08,.46,.99};metal=.85;break;
        case UV:color={.156,.027,.42};shine={.76,.46,1};metal=.87;break;
        case Indigo:color={.074,.039,.159};shine={.81,.68,1};metal=.75;break;
        case Purple:color={.42,.145,.88};shine={.78,.61,1};metal=.6;break;
        case Ice:color={.96,.979,1.};shine=white;metal=.44;break;
        case Steel:color={.305,.351,.446};shine={.91,.946,1};metal=1.;break;
        case Gray:color={.095,.118,.165};shine={.82,.886,1};metal=.86;break;
        case Yellow:color={.71,1.,.112};shine={.94,1.,.62};metal=.38;break;
        case Lilac:color={.686,.52,1.};shine={.83,.75,1};metal=.65;break;
        case Mint:color={.39,.98,.69};shine={.77,1,.97};break;
        case Coral:color={1,.33,.41};shine={1,.78,.62};break;
        default:color={.042,.045,.065};shine={.72,.79,1};metal=.46;break;
    }
    double grain=sin(ix*17.1342+iy*55.692)*12347.19;
    grain=grain-floor(grain)-.5;
    double x=R.x+P.x*.42, y=R.y+P.y*.42,z=R.z;
    auto bell=[](double t,double w){return exp(-t*t/(w*w));};
    double l1=bell(x+.795-y*.47,.255)*curve(y+.86)*curve(z+.735);
    double l2=bell(y-.985-x*.15,.135)*curve(z+1.05);
    double l3=bell(x-.968+y*.31,.167)*curve(z+1.)*curve(y+.988);
    double l4=bell(y+.909+x*.33,.079)*curve(z+.814);
    double l5=bell(x*.72+y*.405+.61,.084)*curve(z+.213);
    double spec=1.36*l1+1.21*l2+.87*l3+.821*l4+.34*l5;
    Vec env=shine*(spec*.92+max(.0,y)*.135)+hue*(.086+edge*.32);
    double bright=diff*(.58+.88*grad+grain*.051)+.075;
    if(m==Ice)bright=.66+.47*bright;
    if(m==Yellow||m==Mint||m==Coral)bright=.68+.41*bright;
    if(m==Blue||m==Purple){
        bright+=.205;
        // Narrow radial highlight across the token face.
        bright+=.16*bell(P.x+.58*P.y+.083,.239);
        if(m==Blue)color.y+=.21*grad;
        if(m==Purple)color.y+=.16*grad;
    }
    if(m==Steel||m==Gray||m==Black)bright+=.12*grain;
    Vec out=(color*bright+env*metal+hue*(.40*f))*ao;
    out=out+white*(.013*grain);
    return out;
}
static void put32(vector<unsigned char> &a,unsigned n){ for(int s=24;s>=0;s-=8)a.push_back((n>>s)&255); }
static void chunk(vector<unsigned char>&a,const char* type,vector<unsigned char>&data){
    put32(a,data.size());size_t j=a.size();
    a.insert(a.end(),type,type+4);a.insert(a.end(),data.begin(),data.end());
    put32(a,crc32(0,a.data()+j,4+data.size()));
}
void render(const Asset &a,int size,int aa){
    int stride=1+4*size;
    vector<unsigned char> buf(stride*size);
    Vec V=a.pose.local({0,0,1});
    for(int y=0;y<size;y++)for(int x=0;x<size;x++){
        int count=0;Vec sum{0,0,0};
        for(int i=0;i<aa;i++)for(int j=0;j<aa;j++){
            double u=(2.*(x+(i+.5)/aa)/size-1.)*a.pose.size;
            double v=(1.-2.*(y+(j+.5)/aa)/size)*a.pose.size;
            Vec p=a.pose.local({u,v,1.82});
            double travel=0.;
            for(int it=0;it<84&&travel<3.51;++it){
                Hit h=scene(p,a.id);
                if(h.d<.00028){
                    sum=sum+shade(p,h.m,a,x*aa+i,y*aa+j);count++;break;
                }
                double t=h.d*.8;
                p=p-V*t;
                travel+=t;
            }
        }
        if(!count)continue;
        int offset=y*stride+1+x*4;
        auto channel=[&](double f){return (unsigned char)round(255*sat(f/count));};
        buf[offset]=channel(sum.x);buf[offset+1]=channel(sum.y);buf[offset+2]=channel(sum.z);buf[offset+3]=round(255.*count/(aa*aa));
    }
    vector<unsigned char> file={137,80,78,71,13,10,26,10},head,end;
    put32(head,size);put32(head,size);
    for(int v:{8,6,0,0,0})head.push_back(v);
    chunk(file,"IHDR",head);
    uLongf length=compressBound(buf.size());
    vector<unsigned char> out(length);
    compress2(out.data(),&length,buf.data(),buf.size(),7);out.resize(length);
    chunk(file,"IDAT",out);chunk(file,"IEND",end);
    auto path=string("rendered/")+a.name+".png";
    FILE* fp=fopen(path.c_str(),"wb");
    if(!fp){perror("rendered/");exit(1);}
    fwrite(file.data(),1,file.size(),fp);fclose(fp);
    printf("%s %zu bytes\n",path.c_str(),file.size());
}
int main(int argc,char**argv){
    const int size=argc>1?clamp(atoi(argv[1]),128,768):448;
    const int aa=argc>2?clamp(atoi(argv[2]),1,4):2;
    vector<thread> workers;
    for(int i=0;i<4;i++)workers.emplace_back([=]{
        for(size_t j=i;j<std::size(all);j+=4)
            if(argc<4 || string(argv[3])==all[j].name)render(all[j],size,aa);
    });
    for(auto &t:workers)t.join();
}
