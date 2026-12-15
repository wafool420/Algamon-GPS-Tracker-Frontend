import React from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";

const tabs = [
  {route:"/fleet", label:"Home", icon:"⌂"},
  {route:"/fleet-map", label:"Map", icon:"◎"},
  {route:"/trucks", label:"Trucks", icon:"▤"},
] as const;
export default function BottomTabs({active}:{active:"/fleet"|"/fleet-map"|"/trucks"}) {
 return <View style={{flexDirection:"row",backgroundColor:"#FFFFFF",borderTopWidth:1,borderTopColor:"#E4EAF3",paddingVertical:7}}>
  {tabs.map(t=><Pressable key={t.route} onPress={()=>{if(t.route!==active)router.replace(t.route);}} accessibilityRole="tab" accessibilityState={{selected:active===t.route}} style={{flex:1,alignItems:"center",paddingVertical:5,gap:2}}>
   <Text style={{fontSize:23,color:active===t.route?"#2563EB":"#8792A6"}}>{t.icon}</Text>
   <Text style={{fontSize:12,fontWeight:active===t.route?"800":"600",color:active===t.route?"#2563EB":"#8792A6"}}>{t.label}</Text>
  </Pressable>)}
 </View>;
}
