package com.spiceroute.subscription;

public enum Plan {
    FREE(0,2,2,15,5),
    PRO(1490,5,10,50,60),
    ENTERPRISE(4990,20,25,200,300);

    public final int price, restaurants, branches, tables, ai;
    Plan(int price,int restaurants,int branches,int tables,int ai) {
        this.price=price; this.restaurants=restaurants; this.branches=branches; this.tables=tables; this.ai=ai;
    }
}
