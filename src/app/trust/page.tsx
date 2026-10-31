import type { Metadata } from "next";
import { FamilyPage } from "@/whatsmedi/website/family-page";
export const metadata:Metadata={title:"Trust, Safety & Privacy | WhatsMedi™",robots:{index:false,follow:false}};
export default function TrustPage(){return <FamilyPage family="trust"/>}
