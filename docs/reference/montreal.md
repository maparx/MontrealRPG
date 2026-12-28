# Montreal sources

| Source | Useful for | Terms |
| --- | --- | --- |
| [3D buildings 2020](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiments-3d-2020-maquette-lod2-avec-textures) | Building scale and street layout in Ville-Marie, Outremont and Côte-des-Neiges–Notre-Dame-de-Grâce | CC BY 4.0, credit required |
| [Balconies and stairs](https://portail-m4s.s3.montreal.ca/pdf/pmr_fiche_patrimoine_balcons_escaliers.pdf), Plateau-Mont-Royal heritage sheet | Shape and size of outdoor stairs and balconies | Facts only. Do not copy its drawings or photos |
| [Crowns](https://portail-m4s.s3.montreal.ca/pdf/pmr_fiche_patrimoine_couronnements.pdf), Plateau-Mont-Royal heritage sheet | Cornices and parapets by period | Facts only. Do not copy its drawings or photos |

Roof heights in that model are accurate to about 30 to 40 cm. Walls are extrapolated from the roofs, not measured.
Whether the models are clean enough to use in the game has not been tested.

## Triplexes

What the two heritage sheets say about houses with several flats, and what `game/src/models/triplex.ts` uses:

- From about 1900, stairs lead from the street to the second floor. They are 1.1 or 2.2 m wide and very steep, and
  partly or fully curved on narrow lots.
- Balconies hang above the entrance doors on the second and third floors, 1.2 to 1.5 m deep.
- Railings are 75 to 90 cm high. Iron bars and steel stairs became common from the 1920s, and wood was used before.
- Ornate sheet-metal cornices were common from about 1895. Raised brick parapets with a stone medallion, such as a maple
  leaf, were popular from the 1910s to the 1930s.

The width of 7.5 m and the height of a floor are our own choices, not from these sources.
