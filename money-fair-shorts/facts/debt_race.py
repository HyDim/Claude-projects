"""Two ways to pay off three cards with the same money each month. Our own example, plain arithmetic.
Minimum payment on every card, everything left over goes to one target. Interest is added once a month."""
def run(cards, pay, order, minimum=25):
    b=[c[0] for c in cards]; paid=0; log=[tuple(b)]; gone={}
    m=0
    while sum(b)>0.005:
        m+=1
        for i,(_,r) in enumerate(cards): x=b[i]*r/12; b[i]+=x; paid+=x
        left=pay
        for i in range(len(b)): p=min(b[i],minimum); b[i]-=p; left-=p
        for i in order:
            p=min(b[i],left); b[i]-=p; left-=p
        for i,v in enumerate(b):
            if v<=0.005 and i not in gone: gone[i]=m
        log.append(tuple(round(v,2) for v in b))
    return m,round(paid,2),gone,log
if __name__=='__main__':
    cards=[(500,.15),(1500,.20),(4000,.25)]; pay=250
    small=run(cards,pay,[0,1,2]); high=run(cards,pay,[2,1,0])
    for name,r in (('smallest first',small),('highest interest first',high)): print(f'{name}: {r[0]} months, ${r[1]:,.2f} interest, month each card is gone {r[2]}')
    print(f'highest interest first saves ${small[1]-high[1]:.2f}')
