using System;
using System.Runtime.InteropServices;

internal static class RoquetifyDwm
{
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWA_BORDER_COLOR = 34;

    [DllImport("dwmapi.dll", PreserveSig = true)]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    [STAThread]
    private static int Main(string[] args)
    {
        if (args == null || args.Length < 2)
        {
            return 0;
        }
        try
        {
            ulong rawHwnd;
            if (!ulong.TryParse(args[0], out rawHwnd) || rawHwnd == 0UL)
            {
                return 0;
            }
            int cornerPref;
            if (!int.TryParse(args[1], out cornerPref))
            {
                cornerPref = 2;
            }
            IntPtr hwnd = new IntPtr(unchecked((long)rawHwnd));
            DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref cornerPref, sizeof(int));

            if (args.Length >= 3)
            {
                uint rawColor;
                if (uint.TryParse(args[2], out rawColor))
                {
                    int colorRef = unchecked((int)rawColor);
                    DwmSetWindowAttribute(hwnd, DWMWA_BORDER_COLOR, ref colorRef, sizeof(int));
                }
            }
        }
        catch
        {
            // Sistemas anteriores ao Windows 11 Build 22000 ignoram graciosamente.
        }
        return 0;
    }
}
