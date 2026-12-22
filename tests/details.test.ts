import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import * as WebIFC from "web-ifc";
import { DetailsReader } from "../src/ifc/details";
import { unitSymbol } from "../src/ifc/units";
import { formatValue } from "../src/ui/format";

async function open(bytes: Uint8Array) {
  const api = new WebIFC.IfcAPI();
  await api.Init();
  api.SetLogLevel(WebIFC.LogLevel.LOG_LEVEL_OFF);
  const model = api.OpenModel(bytes);
  const find = (type: number) => {
    const ids = api.GetLineIDsWithType(model, type);
    return Array.from({ length: ids.size() }, (_, i) => ids.get(i));
  };
  return { reader: new DetailsReader(api, model), find };
}
const file = (path: string) =>
  readFileSync(new URL(path, import.meta.url));

/** A wall with one of each kind of property, in millimetres. */
const SYNTHETIC = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0000000000000000000001',$,'P',$,$,$,$,$,#2);
#2=IFCUNITASSIGNMENT((#3,#4));
#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#4=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);
#5=IFCSIUNIT(*,.LENGTHUNIT.,.CENTI.,.METRE.);
#10=IFCWALL('0000000000000000000002',$,'Wall','North side','Fallback type',$,$,'W-1',.SOLIDWALL.);
#11=IFCWALLTYPE('0000000000000000000003',$,'Type A',$,$,(#40),$,$,$,.SOLIDWALL.);
#12=IFCRELDEFINESBYTYPE('0000000000000000000004',$,$,$,(#10),#11);
#20=IFCPROPERTYSINGLEVALUE('Height',$,IFCLENGTHMEASURE(3000.),$);
#21=IFCPROPERTYSINGLEVALUE('Cover',$,IFCLENGTHMEASURE(3.),#5);
#22=IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(.T.),$);
#23=IFCPROPERTYSINGLEVALUE('Empty',$,$,$);
#24=IFCPROPERTYENUMERATEDVALUE('Exposure',$,(IFCLABEL('XC1'),IFCLABEL('XC2')),$);
#25=IFCPROPERTYBOUNDEDVALUE('Range',$,IFCLENGTHMEASURE(20.),IFCLENGTHMEASURE(10.),$,$);
#26=IFCCOMPLEXPROPERTY('Fire',$,'x',(#27));
#27=IFCPROPERTYSINGLEVALUE('Rating',$,IFCLABEL('REI 90'),$);
#30=IFCPROPERTYSET('0000000000000000000005',$,'Pset_A',$,(#20,#21,#22,#23,#24,#25,#26));
#31=IFCRELDEFINESBYPROPERTIES('0000000000000000000006',$,$,$,(#10),#30);
#32=IFCQUANTITYVOLUME('NetVolume',$,$,1.5,$);
#33=IFCELEMENTQUANTITY('0000000000000000000007',$,'Qto',$,$,(#32));
#34=IFCRELDEFINESBYPROPERTIES('0000000000000000000008',$,$,$,(#10),#33);
#40=IFCPROPERTYSET('0000000000000000000009',$,'Pset_Type',$,(#27));
#50=IFCMATERIAL('Concrete',$,$);
#51=IFCMATERIALLAYER(#50,200.,$,$,$,$,$);
#52=IFCMATERIALLAYERSET((#51),$,$);
#53=IFCRELASSOCIATESMATERIAL('0000000000000000000010',$,$,$,(#11),#52);
#60=IFCROOF('0000000000000000000011',$,'Roof',$,$,$,$,$,$);
#61=IFCSLAB('0000000000000000000012',$,'Part',$,$,$,$,$,$);
#62=IFCRELAGGREGATES('0000000000000000000013',$,$,$,#60,(#61));
#63=IFCRELDEFINESBYPROPERTIES('0000000000000000000014',$,$,$,(#60),#40);
#64=IFCRELASSOCIATESMATERIAL('0000000000000000000015',$,$,$,(#60),#50);
#65=IFCBUILDINGSTOREY('0000000000000000000016',$,'L1',$,$,$,$,$,$,0.);
#66=IFCRELAGGREGATES('0000000000000000000017',$,$,$,#65,(#60));
#67=IFCRELDEFINESBYPROPERTIES('0000000000000000000018',$,$,$,(#65),#33);
ENDSEC;
END-ISO-10303-21;
`;

describe("DetailsReader", () => {
  it("reads every kind of property, units and materials", async () => {
    const { reader } = await open(new TextEncoder().encode(SYNTHETIC));
    expect(reader.read(10)).toEqual({
      description: "North side",
      tag: "W-1",
      predefinedType: "SOLIDWALL",
      typeName: "Type A",
      materials: ["Concrete (200 mm)"],
      groups: [
        {
          name: "Pset_A",
          source: "element",
          rows: [
            { name: "Height", value: 3000, unit: "mm" },
            { name: "Cover", value: 3, unit: "cm" },
            { name: "LoadBearing", value: true, unit: "" },
            { name: "Empty", value: null, unit: "" },
            { name: "Exposure", value: "XC1, XC2", unit: "" },
            { name: "Range", value: "10 \u2013 20", unit: "mm" },
            { name: "Fire / Rating", value: "REI 90", unit: "" },
          ],
        },
        {
          name: "Qto",
          source: "element",
          rows: [{ name: "NetVolume", value: 1.5, unit: "m³" }],
        },
        {
          name: "Pset_Type",
          source: "type",
          rows: [{ name: "Rating", value: "REI 90", unit: "" }],
        },
      ],
    });
  });

  it("adds what is only defined on the whole, but not on the storey", async () => {
    const { reader } = await open(new TextEncoder().encode(SYNTHETIC));
    expect(reader.read(61)).toMatchObject({
      materials: ["Concrete"],
      groups: [{ name: "Pset_Type", source: "assembly" }],
    });
    expect(reader.read(60).groups.map((g) => g.source)).toEqual(["element"]);
  });

  it("reads real exports", async () => {
    const small = await open(file("./fixtures/building-structural.ifc"));
    const wall = small.reader.read(small.find(WebIFC.IFCWALL)[0]);
    const quantities = wall.groups.find(
      (g) => g.name === "Qto_WallBaseQuantities",
    );
    expect(quantities?.rows.find((r) => r.name === "Width")).toEqual({
      name: "Width",
      value: 200,
      unit: "mm",
    });

    const clinic = await open(
      gunzipSync(file("../public/demo/clinic-structural.ifc.gz")),
    );
    const beam = clinic.reader.read(clinic.find(WebIFC.IFCBEAM)[0]);
    expect(beam.typeName).toContain("W460X60");
    expect(beam.groups.length).toBeGreaterThan(3);
  }, 30_000);
});

it("names units", () => {
  const unit = (Name: string, Prefix?: string) =>
    unitSymbol({
      Name: { value: Name },
      Prefix: Prefix ? { value: Prefix } : null,
    });
  expect([
    unit("GRAM", "KILO"),
    unit("SQUARE FOOT"),
    unit("DEGREE"),
    unit("Year"),
    unitSymbol({}),
  ]).toEqual(["kg", "ft²", "°", "year", ""]);
});

it("formats property values", () => {
  expect(formatValue(1234.56789, "m³")).toBe("1,234.568 m³");
  expect(formatValue(0.0000123, "m")).toBe("0.0000123 m");
  expect(formatValue(90, "°")).toBe("90°");
  expect(formatValue(false, "")).toBe("No");
  expect(formatValue(null, "mm")).toBe("\u2013");
});
