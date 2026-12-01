package com.spiceroute.subscription;

public enum Plan {
    FREE(0, 2, 1, 5, 5),
    PRO(1490, 5, 3, 20, 60),
    ENTERPRISE(4990, 20, 10, 50, 300);

    public final int price, restaurants, branchesPerRestaurant, tablesPerWorkspace, ai;

    Plan(int price, int restaurants, int branchesPerRestaurant, int tablesPerWorkspace, int ai) {
        this.price = price;
        this.restaurants = restaurants;
        this.branchesPerRestaurant = branchesPerRestaurant;
        this.tablesPerWorkspace = tablesPerWorkspace;
        this.ai = ai;
    }
}
