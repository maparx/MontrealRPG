# Montreal sources

| Source | Useful for | Terms |
| --- | --- | --- |
| [3D buildings 2020](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiments-3d-2020-maquette-lod2-avec-textures) | Building scale and street layout in Ville-Marie, Outremont and Côte-des-Neiges–Notre-Dame-de-Grâce | CC BY 4.0, credit required |
| [Balconies and stairs](https://portail-m4s.s3.montreal.ca/pdf/pmr_fiche_patrimoine_balcons_escaliers.pdf), Plateau-Mont-Royal heritage sheet | Shape and size of outdoor stairs and balconies | Facts only. Do not copy its drawings or photos |
| [Crowns](https://portail-m4s.s3.montreal.ca/pdf/pmr_fiche_patrimoine_couronnements.pdf), Plateau-Mont-Royal heritage sheet | Cornices and parapets by period | Facts only. Do not copy its drawings or photos |
| [Property assessment units](https://donnees.montreal.ca/dataset/unites-evaluation-fonciere), Ville de Montréal | Place, area, storeys, flats and year of each lot | CC BY 4.0, credit required |
| [Public trees](https://donnees.montreal.ca/dataset/arbres), Ville de Montréal | Place and trunk size of street trees | CC BY 4.0, credit required |
| [Terrain model 2015](https://donnees.montreal.ca/dataset/modele-numerique-de-terrain-mnt), Ville de Montréal | Shape of the land around the cemetery | CC BY 4.0, credit required |
| [Notre-Dame-des-Neiges](https://pc.gc.ca/apps/dfhd/page_nhs_eng.aspx?id=1864), Parks Canada | Layout, monuments and views of the cemetery | Facts only |
| [Rules of the cemetery](https://www.cimetierenotredamedesneiges.ca/en/rules-and-regulations) | What visitors may do | Facts only |

Roof heights in the 3D model are accurate to about 30 to 40 cm. Walls are extrapolated from the roofs, not measured.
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

## The block of rue Fabre

`game/content/maps/plateau-block.json` holds the lots and trees of one block of rue Fabre, copied on 2026-12-28 with:

```
python3 scripts/import_city_block.py "rue Fabre" REM21 4500 4749 game/content/maps/plateau-block.json
```

Credit: Ville de Montréal, [donnees.montreal.ca](https://donnees.montreal.ca), CC BY 4.0, changed. House numbers are not
kept. The script uses the city's data service, which answers for tables. The site refuses programs that download its
large map files.

- Of the 56 lots with homes, 50 have a house from 1900 to 1918. Most lots measure 7.7 by 31.3 m.
- `game/src/tools/make-plateau-block.ts` turns the lots into houses 7.5 to 10 m wide and closes small gaps.
- Styles, the depth of houses, yards, sheds, lamps and the streets at both ends are our own choices.
- The trees are those of today along the road. Some moved up to 3 m to clear our stairs. The trees in the front gardens
  are left out, because they would grow through our balconies.

## The cemetery

- Parks Canada describes 113 hectares of varied land with winding paths, 8 mausoleums and 71 family vaults. It names
  panoramic views of the Université de Montréal, the Oratoire Saint-Joseph and the summit of Westmount.
- The cemetery forbids candles and other open flames, so nobody lights one in the present-day scenes.
- The terrain model comes as one file per borough. The address of the file for Côte-des-Neiges–Notre-Dame-de-Grâce
  answered a program on 2026-12-29, but the file has not been opened or tested.
- The dome of the Oratoire was finished in 1941. Its [lantern was renovated](https://en.wikipedia.org/wiki/Saint_Joseph%27s_Oratory)
  recently, so model the historic state and check the rights first.

## The mountain and its cross

- The [cross](https://en.wikipedia.org/wiki/Mount_Royal_Cross) is a steel tower 31.4 m high. Its arms reach 11 m from end to end.
- `cross-tower` in `game/src/models/route-blocks.ts` has these sizes. Its lattice and lamps are a plain guess. `far-cross` is the same at 35%,
  because it stands nearer than the real one.
- The road, the terrace with a view and the trail to the cross come in the real order. Their bends and distances are invented.

## The Oratoire Saint-Joseph

- [Official site](https://saint-joseph.org/en/incontournable/the-basilica/): the basilica is 105 m long and 97 m high, its
  outer dome is 39 m wide, and its roofs, turrets and dome are copper. The top is 155 m above chemin Queen-Mary.
- [Parks Canada](https://pc.gc.ca/apps/dfhd/page_nhs_eng.aspx?id=10274): a dome with eight sides, a lantern and a cross,
  four turrets with cone-shaped roofs, a front with columns and a gable, a crypt with five arched windows, and 283 steps.
- Four columns stand in front, by [this description](https://www.techno-science.net/fr/definitions/oratoire-saint-joseph-du-mont-royal).
  It gives them 18 m. On photos they look shorter, so ours are 15 m with their base.
- The order of the parts, the half-round window, the brown roofs beside a green dome and the three lanes of stairs were
  seen on public photos and videos. None of them is copied or kept here. Heights between the known sizes are estimates.
- The stone is pale granite in large smooth blocks. Its own material, `granite`, has joints that fade out where they would be
  finer than a pixel, and dirt below ledges.
- `game/src/models/oratory.ts` uses these metres and shrinks them, because the building stands nearer than the real one.
