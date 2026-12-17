// @ts-check
// Three of the demo topologies in adapters.py (SyberLabs/dynamic-circulator), copied by test/circulator/fixtures.json's
// generator. kernel.test.mjs fails if this file and the fixtures disagree.
/** @type {Record<string, import('./kernel.js').Adapter>} */
export const adapters = /** @type {any} */ ({
  "mall": {
    "key": "mall",
    "name": "Enterprise Mall",
    "description": "5-node shopping mall with fashion, food, and tech zones.",
    "undirected": true,
    "nodes": {
      "Entrance": [
        0.1,
        0.1,
        0.1
      ],
      "Food Court": [
        0.1,
        0.9,
        0.0
      ],
      "Tech Store": [
        0.0,
        0.1,
        0.9
      ],
      "Premium Outlet A": [
        0.8,
        0.0,
        0.1
      ],
      "Premium Outlet B": [
        0.9,
        0.1,
        0.0
      ]
    },
    "edges": [
      [
        "Entrance",
        "Food Court",
        5.0
      ],
      [
        "Entrance",
        "Tech Store",
        4.0
      ],
      [
        "Entrance",
        "Premium Outlet A",
        10.0
      ],
      [
        "Food Court",
        "Premium Outlet B",
        6.0
      ],
      [
        "Premium Outlet A",
        "Premium Outlet B",
        3.0
      ],
      [
        "Tech Store",
        "Premium Outlet A",
        7.0
      ]
    ],
    "featureLabels": [
      "Fashion",
      "Food & Bev",
      "Technology"
    ],
    "intentPresets": {
      "Fashion Shopper": [
        1.0,
        0.0,
        0.0
      ],
      "Foodie": [
        0.0,
        1.0,
        0.0
      ],
      "Tech Enthusiast": [
        0.0,
        0.0,
        1.0
      ],
      "Mixed Intent": [
        0.33,
        0.33,
        0.33
      ]
    },
    "defaultBeta": 5.0
  },
  "airport": {
    "key": "airport",
    "name": "Airport Terminal",
    "description": "Directed passenger flow from Security through gates and amenities.",
    "undirected": false,
    "nodes": {
      "Security": [
        0.1,
        0.1,
        0.8
      ],
      "Gate A": [
        0.8,
        0.1,
        0.1
      ],
      "Gate B": [
        0.7,
        0.2,
        0.1
      ],
      "Duty Free": [
        0.9,
        0.0,
        0.1
      ],
      "Restaurant": [
        0.1,
        0.9,
        0.0
      ]
    },
    "edges": [
      [
        "Security",
        "Gate A",
        8.0
      ],
      [
        "Security",
        "Gate B",
        9.0
      ],
      [
        "Security",
        "Duty Free",
        5.0
      ],
      [
        "Security",
        "Restaurant",
        4.0
      ],
      [
        "Restaurant",
        "Gate A",
        6.0
      ],
      [
        "Restaurant",
        "Gate B",
        7.0
      ],
      [
        "Duty Free",
        "Gate A",
        4.0
      ],
      [
        "Duty Free",
        "Gate B",
        5.0
      ]
    ],
    "featureLabels": [
      "Retail Spend",
      "F&B Spend",
      "Time Pressure"
    ],
    "intentPresets": {
      "Business Traveller": [
        0.2,
        0.1,
        0.7
      ],
      "Leisure Shopper": [
        0.8,
        0.1,
        0.1
      ],
      "Foodie Transit": [
        0.1,
        0.8,
        0.1
      ],
      "Neutral": [
        0.33,
        0.33,
        0.33
      ]
    },
    "defaultBeta": 5.0
  },
  "museum": {
    "key": "museum",
    "name": "Natural History Museum",
    "description": "Undirected visitor flow between exhibit halls, gift shop, and café.",
    "undirected": true,
    "nodes": {
      "Lobby": [
        0.1,
        0.1,
        0.1
      ],
      "Modern Art": [
        0.9,
        0.0,
        0.1
      ],
      "Ancient World": [
        0.1,
        0.1,
        0.8
      ],
      "Gift Shop": [
        0.7,
        0.2,
        0.1
      ],
      "Café": [
        0.1,
        0.9,
        0.0
      ]
    },
    "edges": [
      [
        "Lobby",
        "Modern Art",
        4.0
      ],
      [
        "Lobby",
        "Ancient World",
        5.0
      ],
      [
        "Lobby",
        "Gift Shop",
        3.0
      ],
      [
        "Lobby",
        "Café",
        3.5
      ],
      [
        "Modern Art",
        "Gift Shop",
        4.0
      ],
      [
        "Ancient World",
        "Gift Shop",
        4.0
      ],
      [
        "Café",
        "Modern Art",
        6.0
      ]
    ],
    "featureLabels": [
      "Art Affinity",
      "Food & Rest",
      "History Interest"
    ],
    "intentPresets": {
      "Art Lover": [
        0.9,
        0.0,
        0.1
      ],
      "History Buff": [
        0.1,
        0.1,
        0.8
      ],
      "Casual Visitor": [
        0.3,
        0.4,
        0.3
      ],
      "School Group": [
        0.2,
        0.2,
        0.6
      ]
    },
    "defaultBeta": 5.0
  }
});
