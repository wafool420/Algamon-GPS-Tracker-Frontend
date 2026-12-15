import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { getSession } from "../services/session";

export default function Index() {
  const [destination, setDestination] = useState<"/login" | "/fleet" | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;
    getSession()
      .then((session) => {
        if (mounted) setDestination(session ? "/fleet" : "/login");
      })
      .catch(() => {
        if (mounted) setDestination("/login");
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!destination) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#101B30",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return <Redirect href={destination} />;
}
