package com.spiceroute.orders;

import java.util.Set;
import java.util.regex.Pattern;

/** Conservative menu suggestions for dishes the catalog can identify. Owners can save their own combinations. */
final class MenuPairingRules {
    private enum Kind {
        BURGER, BIRYANI, PIZZA, FRIED_CHICKEN, CURRY, MAIN, FRIES, RAITA, SALAD, BREAD, DRINK, DESSERT, OTHER
    }

    private record Match(Kind kind, Pattern pattern) {}

    private static final Match[] MATCHES = {
        match(Kind.BURGER, "burgers?|sandwich(?:es)?|বার্গার|স্যান্ডউইচ"),
        match(Kind.BIRYANI, "bir[iy][aā]ni|briyani|বিরিয়ানি|বিরিয়ানি|বিরিয়ানী"),
        match(Kind.PIZZA, "pizzas?|পিজ্জা"),
        match(Kind.FRIED_CHICKEN, "fried chicken|chicken fry|chicken wings|wings|চিকেন ফ্রাই"),
        match(Kind.RAITA, "raita|রায়তা|রাইতা|রায়তা"),
        match(Kind.SALAD, "salads?|coleslaw|সালাদ"),
        match(Kind.BREAD, "naan|roti|chapati|paratha|flatbread|নান|রুটি|পরোটা"),
        match(Kind.FRIES, "fries|potato wedges|ফ্রাইস|ফ্রেঞ্চ ফ্রাই"),
        match(Kind.CURRY, "curr(?:y|ies)|korma|karahi|masala|কারি|কোরমা"),
        match(Kind.DESSERT, "desserts?|ice cream|cakes?|cheesecakes?|brownies?|sweets?|আইসক্রিম|কেক|মিষ্টি"),
        match(Kind.DRINK, "drinks?|beverages?|soft drinks?|cokes?|coca.?cola|pepsi|sprite|fanta|cola|sodas?|juices?|smoothies?|lassi|lemonade|water|tea|coffee|পানীয়|পানীয়|কোক|জুস|লাচ্ছি|পানি|চা|কফি"),
        match(Kind.MAIN, "mains?|main courses?|platters?|rice dishes?|steaks?|grills?|ভাত|প্রধান খাবার")
    };

    private MenuPairingRules() {}

    static boolean matches(String sourceName, String sourceCategory, String itemName, String itemCategory) {
        Kind source = kind(sourceName, sourceCategory);
        Kind item = kind(itemName, itemCategory);
        Set<Kind> compatible = switch (source) {
            case BURGER, FRIED_CHICKEN -> Set.of(Kind.FRIES, Kind.SALAD, Kind.DRINK);
            case PIZZA -> Set.of(Kind.SALAD, Kind.DRINK);
            case BIRYANI -> Set.of(Kind.RAITA, Kind.SALAD, Kind.DRINK);
            case CURRY -> Set.of(Kind.BREAD, Kind.RAITA, Kind.SALAD, Kind.DRINK);
            case MAIN, DESSERT -> Set.of(Kind.DRINK);
            default -> Set.of();
        };
        return compatible.contains(item);
    }

    private static Kind kind(String name, String category) {
        Kind byName = classify(name);
        return byName == Kind.OTHER ? classify(category) : byName;
    }

    private static Kind classify(String text) {
        if (text == null) return Kind.OTHER;
        for (Match match : MATCHES) {
            if (match.pattern().matcher(text).find()) return match.kind();
        }
        return Kind.OTHER;
    }

    private static Match match(Kind kind, String words) {
        return new Match(kind, Pattern.compile("(?<![\\p{L}\\p{M}])(?:" + words + ")(?![\\p{L}\\p{M}])",
                Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE));
    }
}
