// Original, tiny Y-up FBX scene in centimetres. The arm carries a convex
// plate and translates 160 cm during one second. No third-party media.
export function plate({ unit = 1, animated = true, bad = false } = {}) {
  const tick = 46186158000
  return new TextEncoder().encode(`; FBX 7.4.0 project file
FBXHeaderExtension:  {
  FBXHeaderVersion: 1003
  FBXVersion: 7400
}
GlobalSettings:  {
 Version: 1000
 Properties70:  {
   P: "UpAxis", "int", "Integer", "",1
   P: "UpAxisSign", "int", "Integer", "",1
   P: "FrontAxis", "int", "Integer", "",2
   P: "FrontAxisSign", "int", "Integer", "",1
   P: "CoordAxis", "int", "Integer", "",0
   P: "CoordAxisSign", "int", "Integer", "",1
   P: "UnitScaleFactor", "double", "Number", "",${unit}
 }
}
Objects:  {
 Geometry: 10, "Geometry::Plate", "Mesh" {
    Vertices: *12 {
       a: 0,0,0,200,0,0,200,100,0,0,100,0
    }
    PolygonVertexIndex: *4 {
       a: 0,1,${bad ? 152 : 2},-4
    }
    LayerElementUV: 0 {
       Version: 101
       Name: "UV0"
       MappingInformationType: "ByPolygonVertex"
       ReferenceInformationType: "IndexToDirect"
       UV: *8 { a: 0,0,1,0,1,1,0,1 }
       UVIndex: *4 { a: 0,1,2,3 }
    }
    LayerElementMaterial: 0 {
       Version: 101
       Name: ""
       MappingInformationType: "AllSame"
       ReferenceInformationType: "IndexToDirect"
       Materials: *1 { a: 0 }
    }
    Layer: 0 {
      Version: 100
      LayerElement:  { Type: "LayerElementUV" TypedIndex: 0 }
      LayerElement:  { Type: "LayerElementMaterial" TypedIndex: 0 }
    }
 }
 Material: 13, "Material::Amber", "" {
    Version: 102
    ShadingModel: "phong"
    Properties70:  {
       P: "DiffuseColor", "Color", "", "A",1,0.5,0.25
       P: "DiffuseFactor", "Number", "", "A",1
    }
 }
 Model: 11, "Model::Plate", "Mesh" {
    Version: 232
    Properties70:  {
      P: "Lcl Translation", "Lcl Translation", "", "A",10,20,0
    }
 }
 Model: 12, "Model::Holder", "Null" {
    Version: 232
    Properties70:  {
      P: "Lcl Translation", "Lcl Translation", "", "A",40,0,0
    }
 }
${
  animated
    ? `
 AnimationStack: 20, "AnimStack::Crossing", "" {
    Properties70:  {
      P: "LocalStart", "KTime", "Time", "",0
      P: "LocalStop", "KTime", "Time", "",${tick}
    }
 }
 AnimationLayer: 21, "AnimLayer::Movement", "" {}
 AnimationCurveNode: 22, "AnimCurveNode::T", "" {
   Properties70:  {
      P: "d|X", "Number", "", "A",40
      P: "d|Y", "Number", "", "A",0
      P: "d|Z", "Number", "", "A",0
   }
 }
 AnimationCurve: 23, "AnimCurve::X", "" {
   Default: 40
   KeyVer: 4008
   KeyTime: *2 { a: 0,${tick} }
   KeyValueFloat: *2 { a: 40,200 }
   KeyAttrFlags: *1 { a: 4 }
   KeyAttrDataFloat: *4 { a: 0,0,0,0 }
   KeyAttrRefCount: *1 { a: 2 }
 }`
    : ''
}
}
Connections:  {
 C: "OO",10,11
 C: "OO",13,11
 C: "OO",11,12
 C: "OO",12,0
 ${
   animated
     ? `C: "OO",21,20
 C: "OO",22,21
 C: "OP",22,12,"Lcl Translation"
 C: "OP",23,22,"d|X"`
     : ''
 }
}
`)
}
