// One deal exactly as the backend sends it
export type ServerPromo = {
  _id: string;
  title: string;
  subtitle: string;
  imageUrl: string; // "" = no picture
  isActive: boolean;
};