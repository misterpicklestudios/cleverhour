// Finds a full solution for Klondike draw-one deals (unlimited redeals: every stock card is reachable).
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef uint8_t u8; typedef uint64_t u64;
// card = suit*13+rank, suits 0 clubs 1 diamonds 2 hearts 3 spades
#define R(c) ((c)%13)
#define S(c) ((c)/13)
#define RED(c) (S(c)==1||S(c)==2)
typedef struct { u8 t[7][20], n[7], up[7]; /* up = index of first face-up card */ u8 f[4]; u8 st[24], ns; } St;
typedef struct { u8 kind, card, to; } Mv; // kind 0 stock>found 1 stock>tab 2 tab>found 3 tab>tab
static uint32_t seed; static uint32_t rnd(void){ seed+=0x6D2B79F5; uint32_t t=seed; t=(t^(t>>15))*(1|t); t=(t+((t^(t>>7))*(61|t)))^t; return t^(t>>14); }
static void deal(uint32_t s, St*g){ u8 d[52]; for(int i=0;i<52;i++)d[i]=i; seed=s; for(int i=51;i>0;i--){int j=rnd()%(i+1);u8 x=d[i];d[i]=d[j];d[j]=x;} memset(g,0,sizeof*g); int k=0; for(int c=0;c<7;c++){for(int r=0;r<=c;r++)g->t[c][r]=d[k++]; g->n[c]=c+1; g->up[c]=c;} g->ns=0; while(k<52) g->st[g->ns++]=d[k++]; }
#define HN (1<<24)
static u64*H; static long nodes, LIM; static Mv sol[400]; static int solen;
static u64 mix(u64 x){x^=x>>30;x*=0xbf58476d1ce4e5b9ULL;x^=x>>27;x*=0x94d049bb133111ebULL;return x^(x>>31);}
static u64 key(St*g){ u64 k=0; for(int c=0;c<7;c++){u64 h=7; for(int i=0;i<g->n[c];i++)h=mix(h*131+g->t[c][i]+(i>=g->up[c]?64:0)); k+=h;} for(int s=0;s<4;s++)k+=mix(9000+s*20+g->f[s]); return mix(k)|1; }
static int seen(u64 k){ u64 i=k&(HN-1); for(int p=0;p<16;p++,i=(i+1)&(HN-1)){ if(H[i]==k)return 1; if(!H[i]){H[i]=k;return 0;} } return 0; }
static int fits(St*g,int c,int card){ if(!g->n[c])return R(card)==12; int t=g->t[c][g->n[c]-1]; return R(t)==R(card)+1&&RED(t)!=RED(card); }
static void flip(St*g,int c){ if(g->n[c]&&g->up[c]>=g->n[c])g->up[c]=g->n[c]-1; if(!g->n[c])g->up[c]=0; }
static int safe(St*g,int card){ int r=R(card); if(r<2)return 1; int a=RED(card)?0:1,b=RED(card)?3:2; return g->f[a]>=r-0&&g->f[b]>=r-0; }
static int dfs(St*g,int d){
  if(g->f[0]+g->f[1]+g->f[2]+g->f[3]==52){solen=d;return 1;}
  if(d>=390||++nodes>LIM)return 0; if(seen(key(g)))return 0;
  Mv m[120]; int sc[120],n=0;
  #define ADD(k,c,t,s) (m[n].kind=k,m[n].card=c,m[n].to=t,sc[n++]=s)
  for(int c=0;c<7;c++)if(g->n[c]){int x=g->t[c][g->n[c]-1]; if(g->f[S(x)]==R(x)){ if(safe(g,x)){n=0;ADD(2,x,c,1000);goto go;} ADD(2,x,c,g->up[c]==g->n[c]-1&&g->n[c]>1?90:60);}}
  for(int i=0;i<g->ns;i++){int x=g->st[i]; if(g->f[S(x)]==R(x)){ if(safe(g,x)){n=0;ADD(0,x,0,1000);goto go;} ADD(0,x,0,55);} int kd=0; for(int c=0;c<7;c++)if(fits(g,c,x)){ if(!g->n[c]){if(kd)continue;kd=1;} ADD(1,x,c,30+R(x)/2);}}
  for(int a=0;a<7;a++)if(g->n[a])for(int i=g->up[a];i<g->n[a];i++){int x=g->t[a][i]; int kd=0; for(int b=0;b<7;b++)if(b!=a&&fits(g,b,x)){ if(!g->n[b]){if(kd||i==0)continue;kd=1;}
      if(i==g->up[a]) ADD(3,x,b,i>0?80+i:20); else {int y=g->t[a][i-1]; if(g->f[S(y)]==R(y))ADD(3,x,b,40);} }}
  go:
  for(int i=1;i<n;i++){Mv q=m[i];int s=sc[i],j=i;while(j&&sc[j-1]<s){m[j]=m[j-1];sc[j]=sc[j-1];j--;}m[j]=q;sc[j]=s;}
  for(int i=0;i<n;i++){ St h=*g; int x=m[i].card,to=m[i].to;
    if(m[i].kind<2){int j=0;while(h.st[j]!=x)j++;memmove(h.st+j,h.st+j+1,h.ns-j-1);h.ns--; if(m[i].kind==0)h.f[S(x)]++; else {if(!h.n[to])h.up[to]=0; h.t[to][h.n[to]++]=x;}}
    else if(m[i].kind==2){h.n[to]--;h.f[S(x)]++;flip(&h,to);}
    else {int a,p=0;for(a=0;a<7;a++){for(p=h.up[a];p<h.n[a];p++)if(h.t[a][p]==x)goto f;}f:; if(!h.n[to])h.up[to]=0; int e=h.n[a]; for(int q=p;q<e;q++)h.t[to][h.n[to]++]=h.t[a][q]; h.n[a]=p; flip(&h,a);}
    sol[d]=m[i]; if(dfs(&h,d+1))return 1; if(nodes>LIM)return 0; }
  return 0; }
int main(int ac,char**av){ int want=atoi(av[1]); LIM=atol(av[2]); H=malloc(HN*8); int tried=0,ok=0;
  for(uint32_t s=1;ok<want;s++){ St g; deal(s,&g); memset(H,0,HN*8); nodes=0; tried++; if(dfs(&g,0)){ok++; printf("%u ",s); for(int i=0;i<solen;i++)printf("%d.%d.%d ",sol[i].kind,sol[i].card,sol[i].to); printf("\n");} }
  fprintf(stderr,"tried %d solved %d\n",tried,ok); }
